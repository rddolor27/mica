import { isRecord, type JsonRecord } from '../../providers/shared/answerParts.ts';
import {
  type AppChannel,
  type AppFailure,
  type AppMessage,
  type AppReply,
  failApp,
} from './appChannel.ts';
import {
  addNewestMeta,
  hasBrokenHeaderMark,
  NEWEST_PROTOCOL,
  writeNewestHeaders,
} from './newestProtocol.ts';
import { type AppToolResult, readToolResult } from './toolResult.ts';

const OLDER_PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const FIRST_PROTOCOL_WITH_HEADER = '2025-06-18';
const MAX_LIST_PAGES = 50;
const NO_FORM: JsonRecord = {};

export type ClientInfo = { name: string; version: string };

export type ListedTool = {
  name: string;
  title: string;
  description: string;
  form: JsonRecord;
  onlyReads: boolean;
  destroys: boolean;
};

export type ListedTools = { ok: true; tools: ListedTool[]; brokenNames: string[] };

export class AppConnection {
  readonly #channel: AppChannel;
  readonly #clientInfo: ClientInfo;
  #protocol = '';
  #lastId = 0;

  constructor(channel: AppChannel, clientInfo: ClientInfo) {
    this.#channel = channel;
    this.#clientInfo = clientInfo;
  }

  get isOpen(): boolean {
    return this.#channel.isOpen;
  }

  async sayHello(signal: AbortSignal): Promise<AppFailure | null> {
    const older = await this.#request(
      'initialize',
      {
        protocolVersion: OLDER_PROTOCOLS[0],
        capabilities: {},
        clientInfo: this.#clientInfo,
      },
      signal,
    );
    if (older.ok) return this.#agreeOnOlder(older.result);
    if (older.kind !== 'refused') return older;
    this.#protocol = NEWEST_PROTOCOL;
    const newest = await this.#request('server/discover', {}, signal);
    if (!newest.ok) return newest.kind === 'refused' ? older : newest;
    const versions = newest.result.supportedVersions;
    return Array.isArray(versions) && versions.includes(NEWEST_PROTOCOL)
      ? null
      : failApp('refused', `It speaks only a version of MCP that Mica doesn't know: ${String(versions)}.`);
  }

  async listTools(signal: AbortSignal): Promise<ListedTools | AppFailure> {
    const found: JsonRecord[] = [];
    let cursor: unknown;
    for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
      const reply = await this.#request(
        'tools/list',
        cursor === undefined ? {} : { cursor },
        signal,
      );
      if (!reply.ok) return reply;
      const { tools, nextCursor } = reply.result;
      if (Array.isArray(tools)) found.push(...tools.filter(isRecord));
      if (typeof nextCursor !== 'string' || nextCursor === '') break;
      cursor = nextCursor;
    }
    const read = found.map((tool) => ({ name: String(tool.name), tool: this.#readTool(tool) }));
    return {
      ok: true,
      tools: read.flatMap(({ tool }) => tool ?? []),
      brokenNames: read.filter(({ tool }) => tool === null).map(({ name }) => name),
    };
  }

  async callTool(
    name: string,
    input: JsonRecord,
    form: JsonRecord,
    signal: AbortSignal,
  ): Promise<({ ok: true } & AppToolResult) | AppFailure> {
    const reply = await this.#request('tools/call', { name, arguments: input }, signal, form);
    if (!reply.ok) return reply;
    return reply.result.resultType === 'input_required'
      ? failApp('refused', "It asks for more than the input of the tool, and Mica can't give that yet.")
      : { ok: true, ...readToolResult(reply.result) };
  }

  close(): Promise<void> {
    return this.#channel.close();
  }

  #agreeOnOlder({ protocolVersion }: JsonRecord): AppFailure | null {
    if (typeof protocolVersion !== 'string' || !OLDER_PROTOCOLS.includes(protocolVersion)) {
      return failApp(
        'refused',
        `It speaks a version of MCP that Mica doesn't know: ${String(protocolVersion)}.`,
      );
    }
    this.#protocol = protocolVersion;
    this.#notify('notifications/initialized', {});
    return null;
  }

  async #request(
    method: string,
    params: JsonRecord,
    signal: AbortSignal,
    form: JsonRecord = NO_FORM,
  ): Promise<AppReply> {
    this.#lastId += 1;
    const message = { id: this.#lastId, ...this.#writeParts(method, params, form) };
    const reply = await this.#channel.send(message, signal);
    const isGivenUp = !reply.ok && (reply.kind === 'stopped' || reply.kind === 'tooSlow');
    if (isGivenUp && !this.#cancelsByClosing()) {
      this.#notify('notifications/cancelled', { requestId: message.id });
    }
    return reply;
  }

  #notify(method: string, params: JsonRecord): void {
    void this.#channel.notify(this.#writeParts(method, params, NO_FORM));
  }

  #writeParts(method: string, params: JsonRecord, form: JsonRecord): Omit<AppMessage, 'id'> {
    if (this.#isNewest()) {
      return {
        method,
        params: addNewestMeta(params, this.#clientInfo),
        headers: writeNewestHeaders(method, params, form),
      };
    }
    const headers: Record<string, string> =
      this.#protocol >= FIRST_PROTOCOL_WITH_HEADER
        ? { 'MCP-Protocol-Version': this.#protocol }
        : {};
    return { method, params, headers };
  }

  #isNewest(): boolean {
    return this.#protocol === NEWEST_PROTOCOL;
  }

  #cancelsByClosing(): boolean {
    return this.#channel.cancelsByClosing && this.#isNewest();
  }

  #readTool(tool: JsonRecord): ListedTool | null {
    const { name, title, description, inputSchema: form } = tool;
    if (typeof name !== 'string' || name === '' || !isRecord(form)) return null;
    if (this.#isNewest() && hasBrokenHeaderMark(form)) return null;
    const hints = isRecord(tool.annotations) ? tool.annotations : {};
    const onlyReads = hints.readOnlyHint === true;
    return {
      name,
      title: findText(title) ?? findText(hints.title) ?? name,
      description: findText(description) ?? '',
      form,
      onlyReads,
      destroys: !onlyReads && hints.destructiveHint === true,
    };
  }
}

function findText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}
