import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { AppAddress, AppProgram, AppSetup } from '../../shared/apps.ts';
import { findProgram, findProgramAt } from '../findProgram.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import type { ProgramStart } from '../programs.ts';
import type { JsonRecord } from '../providers/shared/answerParts.ts';
import { fillInKeys, hasOwnKey } from './appKeys.ts';
import {
  type AppChannel,
  type AppFailure,
  describeAbort,
  failApp,
  type NoticeListener,
} from './mcp/appChannel.ts';
import { AppConnection, type ClientInfo, type ListedTools } from './mcp/appConnection.ts';
import { ProgramChannel } from './mcp/programChannel.ts';
import type { AppToolResult } from './mcp/toolResult.ts';
import { type HeaderSource, WebChannel } from './mcp/webChannel.ts';
import type { AppSignIns } from './signIn/appSignIns.ts';

const START_LIMIT_MS = 120_000;
const CALL_LIMIT_MS = 300_000;
const IDLE_LIMIT_MS = 600_000;
const LIST_STAYS_FRESH_MS = 600_000;
const TOOLS_CHANGED = 'notifications/tools/list_changed';

type StartedChannel = { appName: string; channel: AppChannel };

type OpenApp = {
  ok: true;
  started: StartedChannel;
  connection: AppConnection;
  callCount: number;
  idleTimer: NodeJS.Timeout;
  listedAtMs: number;
};

type Outcome<T> = (T & { ok: true }) | AppFailure;

export type AppCall = { toolName: string; input: JsonRecord; form: JsonRecord };

export class AppConnections {
  readonly #folder: string;
  readonly #closedKeyNames: string[];
  readonly #clientInfo: ClientInfo;
  readonly #signIns: AppSignIns;
  readonly #apps = new Map<string, Promise<OpenApp | AppFailure>>();
  readonly #startedChannels = new Set<StartedChannel>();

  constructor(
    folder: string,
    closedKeyNames: string[],
    clientInfo: ClientInfo,
    signIns: AppSignIns,
  ) {
    this.#folder = folder;
    this.#closedKeyNames = closedKeyNames;
    this.#clientInfo = clientInfo;
    this.#signIns = signIns;
    process.once('exit', () => {
      for (const { channel } of this.#startedChannels) channel.closeAtOnce();
    });
  }

  isRunning({ name }: AppSetup): boolean {
    return [...this.#startedChannels].some(
      ({ appName, channel }) => appName === name && channel.isOpen,
    );
  }

  readAddress(app: AppSetup): { ok: true; url: string } | Refusal {
    const filled = fillInKeys(app, this.#findFolder(app), this.#closedKeyNames);
    if (!filled.ok) return filled;
    const { address } = filled.setup;
    return address && !hasOwnKey(address)
      ? { ok: true, url: address.url }
      : refuse('This app has no sign-in.');
  }

  listTools(app: AppSetup, signal: AbortSignal): Promise<ListedTools | AppFailure> {
    return this.#use(app, signal, async (open) => {
      const listed = await open.connection.listTools(limitTime(signal, START_LIMIT_MS));
      if (listed.ok) open.listedAtMs = Date.now();
      return listed;
    });
  }

  async hasFreshList({ name }: AppSetup): Promise<boolean> {
    const open = await this.#apps.get(name);
    return open?.ok === true && Date.now() - open.listedAtMs < LIST_STAYS_FRESH_MS;
  }

  callTool(
    app: AppSetup,
    { toolName, input, form }: AppCall,
    signal: AbortSignal,
  ): Promise<Outcome<AppToolResult>> {
    return this.#use(app, signal, ({ connection }) =>
      connection.callTool(toolName, input, form, limitTime(signal, CALL_LIMIT_MS)),
    );
  }

  async close(name: string): Promise<void> {
    const opening = this.#apps.get(name);
    this.#apps.delete(name);
    const open = await opening;
    if (!open?.ok) return;
    clearTimeout(open.idleTimer);
    await open.connection.close();
    this.#startedChannels.delete(open.started);
  }

  async #use<T>(
    app: AppSetup,
    signal: AbortSignal,
    act: (open: OpenApp) => Promise<Outcome<T>>,
  ): Promise<Outcome<T>> {
    const outcome = await this.#useOnce(app, signal, act);
    return outcome.ok || outcome.kind !== 'sessionEnded'
      ? outcome
      : this.#useOnce(app, signal, act);
  }

  async #useOnce<T>(
    app: AppSetup,
    signal: AbortSignal,
    act: (open: OpenApp) => Promise<Outcome<T>>,
  ): Promise<Outcome<T>> {
    const open = await waitUnlessStopped(this.#findOpen(app), signal);
    if (!open.ok) return open;
    clearTimeout(open.idleTimer);
    open.callCount += 1;
    try {
      const outcome = await act(open);
      const hasEnded = !outcome.ok && ['lost', 'sessionEnded'].includes(outcome.kind);
      if (hasEnded) await this.close(app.name);
      return outcome;
    } finally {
      open.callCount -= 1;
      if (open.callCount === 0) {
        open.idleTimer = this.#closeWhenIdle(app.name);
      }
    }
  }

  async #findOpen(app: AppSetup): Promise<OpenApp | AppFailure> {
    const known = await this.#apps.get(app.name);
    if (known?.ok && known.connection.isOpen) return known;
    if (known) await this.close(app.name);
    const opening = this.#apps.get(app.name) ?? this.#open(app);
    this.#apps.set(app.name, opening);
    const open = await opening;
    if (!open.ok && this.#apps.get(app.name) === opening) this.#apps.delete(app.name);
    return open;
  }

  async #open(app: AppSetup): Promise<OpenApp | AppFailure> {
    const noteNotice: NoticeListener = (method) => {
      if (method === TOOLS_CHANGED) void this.#forgetList(app.name);
    };
    const created = this.#createChannel(app, noteNotice);
    if (!created.ok) return failApp('refused', created.message);
    const started = { appName: app.name, channel: created.channel };
    this.#startedChannels.add(started);
    const connection = new AppConnection(created.channel, this.#clientInfo);
    const failure = await connection.sayHello(AbortSignal.timeout(START_LIMIT_MS));
    if (failure) {
      await connection.close();
      this.#startedChannels.delete(started);
      return failure;
    }
    return {
      ok: true,
      started,
      connection,
      callCount: 0,
      idleTimer: this.#closeWhenIdle(app.name),
      listedAtMs: 0,
    };
  }

  #closeWhenIdle(name: string): NodeJS.Timeout {
    return setTimeout(() => void this.close(name), IDLE_LIMIT_MS).unref();
  }

  async #forgetList(name: string): Promise<void> {
    const open = await this.#apps.get(name);
    if (open?.ok) open.listedAtMs = 0;
  }

  #createChannel(
    app: AppSetup,
    noteNotice: NoticeListener,
  ): { ok: true; channel: AppChannel } | { ok: false; message: string } {
    const workFolder = this.#findFolder(app);
    const filled = fillInKeys(app, workFolder, this.#closedKeyNames);
    if (!filled.ok) return filled;
    const { program, address } = filled.setup;
    if (address) {
      const headers = this.#createHeaderSource(app.name, address);
      return { ok: true, channel: new WebChannel(address.url, headers, noteNotice) };
    }
    if (!program) return { ok: false, message: 'It has no program and no address.' };
    if (app.folder === undefined) mkdirSync(workFolder, { recursive: true });
    const start = findStart(program, workFolder);
    return start
      ? { ok: true, channel: new ProgramChannel(start, noteNotice) }
      : {
          ok: false,
          message: `Mica can't find the program ${program.command} on this computer. Install it first, or give its full path.`,
        };
  }

  #findFolder({ name, folder }: AppSetup): string {
    return folder ?? join(this.#folder, name);
  }

  #createHeaderSource(appName: string, address: AppAddress): HeaderSource {
    const signIns = this.#signIns;
    const ownHeaders = Object.fromEntries(address.headers.map(({ name, value }) => [name, value]));
    if (hasOwnKey(address)) {
      return {
        read: async () => ({ ok: true, headers: ownHeaders }),
        renewAfter: async (refusal) => refusal,
      };
    }
    return {
      async read(signal) {
        const read = await signIns.readToken(appName, address.url, signal);
        if (!read.ok) return read;
        const { token } = read;
        return {
          ok: true,
          headers: { ...ownHeaders, ...(token !== null && { authorization: `Bearer ${token}` }) },
        };
      },
      renewAfter: (refusal) => signIns.renewAfter(refusal, appName, address.url),
    };
  }
}

function findStart(
  { command, arguments: values, variables }: AppProgram,
  folder: string,
): ProgramStart | null {
  const found = /[\\/]/.test(command)
    ? findProgramAt(resolve(folder, command))
    : findProgram(command);
  return (
    found && {
      file: found.file,
      arguments: [...found.firstArguments, ...values],
      folder,
      variables: Object.fromEntries(variables.map(({ name, value }) => [name, value])),
    }
  );
}

function limitTime(signal: AbortSignal, limitMs: number): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(limitMs)]);
}

function waitUnlessStopped<T>(
  promise: Promise<T | AppFailure>,
  signal: AbortSignal,
): Promise<T | AppFailure> {
  if (signal.aborted) return Promise.resolve(describeAbort(signal));
  return new Promise((resolvePromise, reject) => {
    const giveUp = () => resolvePromise(describeAbort(signal));
    signal.addEventListener('abort', giveUp, { once: true });
    promise
      .then(resolvePromise, reject)
      .finally(() => signal.removeEventListener('abort', giveUp));
  });
}
