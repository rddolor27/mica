import {
  type AppChange,
  type AppInfo,
  type AppSetup,
  type AppsInfo,
  type AppTool,
  type FoundSetups,
  nameAppTool,
  type SavedApp,
  type StartedSignIn,
} from '../../shared/apps.ts';
import { readTextFileAtOnce } from '../folderWork/textFile.ts';
import { findPlace, findWorkFolder, refuse, type Refusal } from '../folderWork/workFolder.ts';
import { isRecord, type JsonRecord, parseJson } from '../providers/shared/answerParts.ts';
import type { CommandResult } from '../requirementsFlow.ts';
import type { AppConnections } from './appConnections.ts';
import { hasOwnKey } from './appKeys.ts';
import type { AppShelf } from './appShelf.ts';
import { type AppFailure, failApp } from './mcp/appChannel.ts';
import type { AppToolResult } from './mcp/toolResult.ts';
import {
  describeOnlyProblem,
  readSetupFile,
  readSetupText,
  readSetupWords,
} from './setupReader.ts';
import type { AppSignIns, FinishedSignIn } from './signIn/appSignIns.ts';

const SETUP_FILE_NAME = '.mcp.json';
const CHANGED_TOOL_TEXT =
  'The app changed this tool, so Mica closed it. The owner has to look at it in Settings, under Apps, first.';

const KEY_REFUSED_TEXT =
  'It did not accept the key. Check the key in the .env file, then close Mica and open it again.';
const SIGN_IN_PLACE_TEXT = 'The owner can do that sign-in in Mica, in Settings under Apps.';

export type SetupSource = { text?: string; words?: string[]; folder?: string };

export type UsableTool = { fullName: string; appName: string; tool: AppTool };

export class AppKeeper {
  readonly #shelf: AppShelf;
  readonly #connections: AppConnections;
  readonly #signIns: AppSignIns;
  readonly #problems = new Map<string, string>();
  readonly #leftOutTools = new Map<string, string[]>();

  constructor(shelf: AppShelf, connections: AppConnections, signIns: AppSignIns) {
    this.#shelf = shelf;
    this.#connections = connections;
    this.#signIns = signIns;
  }

  async readInfo(): Promise<AppsInfo> {
    return {
      apps: await Promise.all(this.#shelf.list().map((app) => this.#describeApp(app))),
      fileProblem: this.#shelf.fileProblem,
      signInProblem: await this.#signIns.readProblem(),
    };
  }

  findSetups({ text, words, folder = '' }: SetupSource): FoundSetups {
    if (text !== undefined) return readSetupText(text);
    const found = findWorkFolder(folder);
    if (words !== undefined) return readSetupWords(words, found.ok ? found.folder : undefined);
    return found.ok ? findFolderSetups(found.folder) : describeOnlyProblem(found.message);
  }

  async connect(setup: AppSetup): Promise<CommandResult> {
    const added = this.#shelf.add(setup);
    if (added.ok) await this.check(setup.name);
    return added;
  }

  async check(name: string): Promise<CommandResult> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    await this.#connections.close(app.name);
    const failure = await this.#updateTools(app, new AbortController().signal);
    const address = this.#connections.readAddress(app);
    if (!failure && address.ok) await this.#signIns.lookForOffer(app.name, address.url);
    return failure && !this.#canSignIn(app, failure) ? refuse(failure.message) : { ok: true };
  }

  async startSignIn(name: string): Promise<({ ok: true } & StartedSignIn) | Refusal> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    const address = this.#connections.readAddress(app);
    if (!address.ok) return address;
    const started = await this.#signIns.start(app, address.url);
    if (started.ok) this.#problems.delete(app.name);
    return started;
  }

  async finishSignIn(answer: URLSearchParams): Promise<FinishedSignIn> {
    const finished = await this.#signIns.finish(answer);
    const { appName, problem } = finished;
    if (appName === null) return finished;
    if (problem === null) await this.check(appName);
    else this.#problems.set(appName, problem);
    this.#signIns.stopWaiting(appName);
    return finished;
  }

  async signOut(name: string): Promise<CommandResult> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    if (!this.#signIns.stopWaiting(app.name)) await this.#signIns.signOut(app.name);
    return this.check(app.name);
  }

  async change(name: string, change: AppChange): Promise<CommandResult> {
    const changed = this.#shelf.change(name, change);
    const app = this.#shelf.find(name);
    if (changed.ok && app && !app.isOn) await this.#connections.close(app.name);
    if (changed.ok && app && change.signIn) this.#signIns.forgetMissingClient(app.name);
    return changed;
  }

  async remove(name: string): Promise<CommandResult> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    const removed = this.#shelf.remove(name);
    if (!removed.ok) return removed;
    this.#problems.delete(app.name);
    this.#leftOutTools.delete(app.name);
    await this.#connections.close(app.name);
    await this.#signIns.signOut(app.name);
    return removed;
  }

  listUsableTools(folder: string | null, isAlone: boolean): UsableTool[] {
    return this.#shelf
      .list()
      .filter((app) => app.isOn && (app.folder === undefined || isSameFolder(app.folder, folder)))
      .flatMap(({ name, tools }) =>
        tools
          .filter(({ use }) => use === 'free' || (isAlone && use === 'ask'))
          .map((tool) => ({ fullName: nameAppTool(name, tool.name), appName: name, tool })),
      );
  }

  async callTool(
    { appName, tool }: UsableTool,
    input: JsonRecord,
    signal: AbortSignal,
  ): Promise<({ ok: true } & AppToolResult) | AppFailure> {
    const app = this.#shelf.find(appName);
    if (!app) return failApp('refused', 'The owner removed this app.');
    if (!(await this.#connections.hasFreshList(app))) {
      const failure = await this.#updateTools(app, signal);
      if (failure) return failApp('refused', this.#describeFailure(app, failure));
    }
    const known = this.#shelf.find(appName)?.tools.find(({ name }) => name === tool.name);
    if (!known) return failApp('refused', 'The app does not have this tool anymore.');
    if (known.isNew) return failApp('refused', CHANGED_TOOL_TEXT);
    const form = parseJson(known.form);
    const outcome = await this.#connections.callTool(
      app,
      { toolName: tool.name, input, form: isRecord(form) ? form : {} },
      signal,
    );
    if (outcome.ok || outcome.kind === 'refused') return outcome;
    this.#noteProblem(app, outcome);
    return { ...outcome, message: this.#describeFailure(app, outcome) };
  }

  async #updateTools(app: SavedApp, signal: AbortSignal): Promise<AppFailure | null> {
    const listed = await this.#connections.listTools(app, signal);
    this.#noteProblem(app, listed);
    if (!listed.ok) return listed;
    this.#leftOutTools.set(app.name, listed.brokenNames);
    const saved = this.#shelf.noteListedTools(app.name, listed.tools);
    return saved.ok ? null : failApp('refused', saved.message);
  }

  #canSignIn({ address }: SavedApp, { kind }: AppFailure): boolean {
    return kind === 'needsSignIn' && address !== undefined && !hasOwnKey(address);
  }

  #noteProblem(app: SavedApp, outcome: { ok: true } | AppFailure): void {
    if (outcome.ok) {
      this.#problems.delete(app.name);
    } else if (this.#canSignIn(app, outcome)) {
      this.#problems.delete(app.name);
      this.#signIns.noteRefusal(app.name, outcome.signInHint ?? '');
    } else if (outcome.kind !== 'stopped') {
      this.#problems.set(app.name, this.#describeFailure(app, outcome));
    }
  }

  #describeFailure(app: SavedApp, failure: AppFailure): string {
    if (failure.kind !== 'needsSignIn') return failure.message;
    return this.#canSignIn(app, failure)
      ? `${failure.message} ${SIGN_IN_PLACE_TEXT}`
      : KEY_REFUSED_TEXT;
  }

  async #describeApp(app: SavedApp): Promise<AppInfo> {
    return {
      ...app,
      isRunning: this.#connections.isRunning(app),
      problem: this.#problems.get(app.name) ?? null,
      leftOutTools: this.#leftOutTools.get(app.name) ?? [],
      signIn: await this.#signIns.describe(app),
    };
  }
}

function findFolderSetups(folder: string): FoundSetups {
  const place = findPlace(folder, SETUP_FILE_NAME);
  if (!place.ok) return describeOnlyProblem(place.message);
  if (!place.exists) return describeOnlyProblem(`There is no ${SETUP_FILE_NAME} in ${folder}.`);
  const file = readTextFileAtOnce(place);
  return file.ok ? readSetupFile(file.text, folder) : describeOnlyProblem(file.message);
}

function isSameFolder(folder: string, otherFolder: string | null): boolean {
  return folder.toLowerCase() === otherFolder?.toLowerCase();
}
