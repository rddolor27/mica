import { isRecord, type JsonRecord, parseJson } from '../../providers/shared/answerParts.ts';
import {
  answerRequestOfApp,
  type AppChannel,
  type AppFailure,
  type AppMessage,
  type AppNotice,
  type AppReply,
  describeAbort,
  failApp,
  MAX_MESSAGE_LENGTH,
  type NoticeListener,
  readErrorText,
  readNotice,
  readReplyTo,
  writeNotice,
  writeRequest,
} from './appChannel.ts';
import { createEventReader } from './eventStream.ts';

const SESSION_HEADER = 'mcp-session-id';
const NOTICE_LIMIT_MS = 10_000;
const GOODBYE_LIMIT_MS = 3000;

export type ReadHeaders = (
  signal: AbortSignal,
) => Promise<{ ok: true; headers: Record<string, string> } | AppFailure>;

type Answer = { ok: true; response: Response } | AppFailure;

export class WebChannel implements AppChannel {
  readonly isOpen = true;
  readonly cancelsByClosing = true;
  readonly #url: string;
  readonly #readHeaders: ReadHeaders;
  readonly #noteNotice: NoticeListener;
  #sessionId: string | null = null;

  constructor(url: string, readHeaders: ReadHeaders, noteNotice: NoticeListener) {
    this.#url = url;
    this.#readHeaders = readHeaders;
    this.#noteNotice = noteNotice;
  }

  async send(message: AppMessage, signal: AbortSignal): Promise<AppReply> {
    const answer = await this.#post(writeRequest(message), message.headers, signal);
    if (!answer.ok) return answer;
    const { response } = answer;
    this.#sessionId = response.headers.get(SESSION_HEADER) ?? this.#sessionId;
    try {
      return await this.#readAnswer(message.id, response, message.headers, signal);
    } catch (error) {
      return signal.aborted ? describeAbort(signal) : describeLostConnection(error);
    }
  }

  async notify(notice: AppNotice): Promise<void> {
    const signal = AbortSignal.timeout(NOTICE_LIMIT_MS);
    const answer = await this.#post(writeNotice(notice), notice.headers, signal);
    if (answer.ok) await answer.response.body?.cancel();
  }

  async close(): Promise<void> {
    if (this.#sessionId === null) return;
    const signal = AbortSignal.timeout(GOODBYE_LIMIT_MS);
    const read = await this.#readHeaders(signal);
    if (!read.ok) return;
    await fetch(this.#url, {
      method: 'DELETE',
      headers: { ...read.headers, [SESSION_HEADER]: this.#sessionId },
      redirect: 'manual',
      signal,
    }).then((response) => response.body?.cancel(), ignoreMissedGoodbye);
  }

  closeAtOnce(): void {}

  async #post(
    body: string,
    messageHeaders: Record<string, string>,
    signal: AbortSignal,
  ): Promise<Answer> {
    const read = await this.#readHeaders(signal);
    if (!read.ok) return read;
    try {
      const response = await fetch(this.#url, {
        method: 'POST',
        headers: {
          ...read.headers,
          ...messageHeaders,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(this.#sessionId !== null && { [SESSION_HEADER]: this.#sessionId }),
        },
        body,
        redirect: 'manual',
        signal,
      });
      return response.ok ? { ok: true, response } : await this.#describeRefusal(response);
    } catch (error) {
      return signal.aborted ? describeAbort(signal) : describeLostConnection(error);
    }
  }

  async #describeRefusal(response: Response): Promise<AppFailure> {
    const { status, headers } = response;
    if (status === 401) {
      await response.body?.cancel();
      return {
        ...failApp('needsSignIn', 'It needs you to sign in.'),
        signInHint: headers.get('www-authenticate') ?? '',
      };
    }
    if (status === 404 && this.#sessionId !== null) {
      await response.body?.cancel();
      return failApp('sessionEnded', 'It ended the connection.');
    }
    if (status >= 300 && status < 400) {
      await response.body?.cancel();
      return failApp(
        'refused',
        `The address sends Mica on to ${headers.get('location') ?? 'another address'}. Use that address if you trust it.`,
      );
    }
    const message = parseJson(await readText(response));
    const reason = isRecord(message) ? readErrorText(message) : null;
    const text = reason ?? `It answered with error ${status}.`;
    return failApp(status >= 500 || status === 429 ? 'lost' : 'refused', text);
  }

  async #readAnswer(
    id: number,
    response: Response,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<AppReply> {
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.startsWith('text/event-stream')) {
      const message = parseJson(await readText(response));
      return (
        (isRecord(message) ? readReplyTo(id, message) : null) ??
        failApp('refused', 'It sent an answer that Mica cannot read. Is this the address of its MCP server?')
      );
    }
    let reply: AppReply | null = null;
    const readEvent = createEventReader((data) => {
      const message = parseJson(data);
      if (isRecord(message)) reply ??= this.#readMessage(id, message, headers, signal);
    });
    for await (const text of readTextParts(response)) {
      readEvent(text);
      if (reply) return reply;
    }
    return failApp('lost', 'It closed the connection before it answered.');
  }

  #readMessage(
    id: number,
    message: JsonRecord,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): AppReply | null {
    const answer = answerRequestOfApp(message);
    if (answer !== null) {
      void this.#post(answer, headers, signal);
      return null;
    }
    const notice = readNotice(message);
    if (notice !== null) this.#noteNotice(notice);
    return readReplyTo(id, message);
  }
}

async function readText(response: Response): Promise<string> {
  let text = '';
  for await (const part of readTextParts(response)) text += part;
  return text;
}

async function* readTextParts(response: Response): AsyncGenerator<string> {
  if (!response.body) return;
  const decoder = new TextDecoder();
  let length = 0;
  for await (const bytes of response.body as AsyncIterable<Uint8Array>) {
    length += bytes.length;
    if (length > MAX_MESSAGE_LENGTH) throw new Error('The answer is too long.');
    yield decoder.decode(bytes, { stream: true });
  }
}

function describeLostConnection(error: unknown): AppFailure {
  if (!(error instanceof Error)) return failApp('lost', String(error));
  const cause = error.cause instanceof Error ? error.cause.message : '';
  return failApp('lost', `No connection. ${cause === '' ? error.message : cause}`);
}

function ignoreMissedGoodbye(): void {}
