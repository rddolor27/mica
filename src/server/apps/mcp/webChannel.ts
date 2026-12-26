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
  type NoticeListener,
  readErrorText,
  readNotice,
  readReplyTo,
  writeNotice,
  writeRequest,
} from './appChannel.ts';
import { createEventReader } from './eventStream.ts';
import { describeLostConnection, readText, readTextParts } from './webAnswer.ts';

const SESSION_HEADER = 'mcp-session-id';
const NOTICE_LIMIT_MS = 10_000;
const GOODBYE_LIMIT_MS = 3000;
const NEEDS_MORE_RIGHTS = /error="?insufficient_scope/i;

export type HeaderSource = {
  read(signal: AbortSignal): Promise<{ ok: true; headers: Record<string, string> } | AppFailure>;
  renewAfter(refusal: AppFailure): Promise<AppFailure | null>;
};

type Answer = { ok: true; response: Response } | AppFailure;

export class WebChannel implements AppChannel {
  readonly isOpen = true;
  readonly cancelsByClosing = true;
  readonly #url: string;
  readonly #headers: HeaderSource;
  readonly #noteNotice: NoticeListener;
  #sessionId: string | null = null;

  constructor(url: string, headers: HeaderSource, noteNotice: NoticeListener) {
    this.#url = url;
    this.#headers = headers;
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
    const read = await this.#headers.read(signal);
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
    const answer = await this.#postOnce(body, messageHeaders, signal);
    if (answer.ok || !isAboutOldSignIn(answer)) return answer;
    const failure = await this.#headers.renewAfter(answer);
    return failure ?? this.#postOnce(body, messageHeaders, signal);
  }

  async #postOnce(
    body: string,
    messageHeaders: Record<string, string>,
    signal: AbortSignal,
  ): Promise<Answer> {
    const read = await this.#headers.read(signal);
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
    const signInHint = headers.get('www-authenticate') ?? '';
    const needsMoreRights = status === 403 && NEEDS_MORE_RIGHTS.test(signInHint);
    if (status === 401 || needsMoreRights) {
      await response.body?.cancel();
      const message = needsMoreRights
        ? 'It needs more rights than the last sign-in gave it.'
        : 'It needs a sign-in.';
      return { ...failApp('needsSignIn', message), signInHint };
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

function isAboutOldSignIn({ kind, signInHint = '' }: AppFailure): boolean {
  return kind === 'needsSignIn' && !NEEDS_MORE_RIGHTS.test(signInHint);
}

function ignoreMissedGoodbye(): void {}
