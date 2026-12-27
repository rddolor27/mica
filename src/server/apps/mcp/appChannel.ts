import { isRecord, type JsonRecord } from '../../providers/shared/answerParts.ts';

export const MAX_MESSAGE_LENGTH = 16_000_000;

const UNKNOWN_METHOD = -32601;

export type AppFailureKind =
  | 'refused'
  | 'needsSignIn'
  | 'sessionEnded'
  | 'lost'
  | 'tooSlow'
  | 'stopped';

export type AppFailure = {
  ok: false;
  kind: AppFailureKind;
  message: string;
  signInHint?: string;
};

export type AppReply = { ok: true; result: JsonRecord } | AppFailure;

export type AppMessage = {
  id: number;
  method: string;
  params: JsonRecord;
  headers: Record<string, string>;
};

export type AppNotice = Omit<AppMessage, 'id'>;

export type NoticeListener = (method: string) => void;

export type AppChannel = {
  readonly isOpen: boolean;
  readonly cancelsByClosing: boolean;
  send(message: AppMessage, signal: AbortSignal): Promise<AppReply>;
  notify(notice: AppNotice): Promise<void>;
  close(): Promise<void>;
  closeAtOnce(): void;
};

export function failApp(kind: AppFailureKind, message: string): AppFailure {
  return { ok: false, kind, message };
}

export function describeAbort(signal: AbortSignal): AppFailure {
  const isTooSlow = signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError';
  return isTooSlow
    ? failApp('tooSlow', 'It took too long to answer.')
    : failApp('stopped', 'The work was stopped.');
}

export function writeRequest({ id, method, params }: AppMessage): string {
  return JSON.stringify({ jsonrpc: '2.0', id, method, params });
}

export function writeNotice({ method, params }: AppNotice): string {
  return JSON.stringify({ jsonrpc: '2.0', method, params });
}

export function readReplyTo(id: number, message: JsonRecord): AppReply | null {
  if (message.id !== id || typeof message.method === 'string') return null;
  if (isRecord(message.result)) return { ok: true, result: message.result };
  return failApp('refused', readErrorText(message) ?? 'It sent an answer that Mica cannot read.');
}

export function readErrorText({ error }: JsonRecord): string | null {
  if (!isRecord(error)) return null;
  return typeof error.message === 'string' && error.message.trim() !== ''
    ? error.message.trim()
    : `It answered with error ${String(error.code)}.`;
}

export function answerRequestOfApp({ id, method }: JsonRecord): string | null {
  if (typeof method !== 'string' || (typeof id !== 'number' && typeof id !== 'string')) return null;
  return JSON.stringify(
    method === 'ping'
      ? { jsonrpc: '2.0', id, result: {} }
      : { jsonrpc: '2.0', id, error: { code: UNKNOWN_METHOD, message: 'Mica does not offer this.' } },
  );
}

export function readNotice({ id, method }: JsonRecord): string | null {
  return id === undefined && typeof method === 'string' ? method : null;
}
