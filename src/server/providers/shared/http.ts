import { setTimeout as wait } from 'node:timers/promises';
import type { ModelErrorKind, ModelFailure } from '../../model.ts';
import { cleanErrorDetail, isRecord, parseJson } from './answerParts.ts';

const MAX_RETRIES = 2;
const FIRST_RETRY_DELAY_MS = 1500;
const LONGEST_RETRY_DELAY_MS = 60_000;
const NEVER_SENT_CODES = new Set<unknown>([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

const ERROR_TEXTS: Record<ModelErrorKind, string> = {
  notSetUp: 'is not set up',
  wrongKey: 'did not accept the API key',
  noBalance: 'says the account has no balance or quota left',
  rateLimited: 'says there were too many requests',
  tooLong: 'says the request is too long',
  badRequest: 'did not accept the request',
  serverError: 'had a server error',
  noConnection: 'could not be reached',
};

type JsonRequest = {
  providerLabel: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  signal: AbortSignal;
  findSpecialErrorKind?(status: number, body: unknown): ModelErrorKind | null;
};

type Attempt =
  | { ok: true; value: unknown }
  | { ok: false; failure: ModelFailure; canRetry: boolean; retryAfterMs: number | null };

export async function postJson(
  request: JsonRequest,
): Promise<{ ok: true; value: unknown } | ModelFailure> {
  for (let retryCount = 0; ; retryCount += 1) {
    const attempt = await postOnce(request);
    if (attempt.ok) return attempt;
    const delayMs = attempt.retryAfterMs ?? FIRST_RETRY_DELAY_MS * 2 ** retryCount;
    if (!attempt.canRetry || retryCount >= MAX_RETRIES || delayMs > LONGEST_RETRY_DELAY_MS) {
      return attempt.failure;
    }
    await wait(delayMs, undefined, { signal: request.signal });
  }
}

async function postOnce(request: JsonRequest): Promise<Attempt> {
  const { providerLabel, url, headers, body, signal } = request;
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      redirect: 'manual',
      signal,
    });
    text = await response.text();
  } catch (error) {
    if (signal.aborted) throw error;
    const wasNeverSent = NEVER_SENT_CODES.has(findCauseCode(error));
    const kind = wasNeverSent ? 'noConnection' : 'serverError';
    const problem = wasNeverSent
      ? ERROR_TEXTS.noConnection
      : 'broke the connection before its answer came';
    return {
      ok: false,
      failure: { ok: false, kind, message: `${providerLabel} ${problem}.` },
      canRetry: wasNeverSent,
      retryAfterMs: null,
    };
  }
  const value = parseJson(text);
  if (response.ok && value !== undefined) return { ok: true, value };
  const kind = response.ok
    ? 'serverError'
    : (request.findSpecialErrorKind?.(response.status, value) ?? findErrorKind(response.status));
  const canRepeatKey = kind === 'wrongKey' && response.status !== 403;
  const detail = canRepeatKey ? '' : findErrorDetail(value);
  const message = `${providerLabel} ${ERROR_TEXTS[kind]} (code ${response.status}). ${detail}`;
  return {
    ok: false,
    failure: { ok: false, kind, message: message.trim() },
    canRetry:
      !response.ok &&
      response.headers.get('x-should-retry') !== 'false' &&
      (kind === 'rateLimited' || kind === 'serverError'),
    retryAfterMs: readRetryAfterMs(response.headers),
  };
}

function findCauseCode(error: unknown): unknown {
  return (error as { cause?: { code?: unknown } }).cause?.code;
}

function findErrorKind(status: number): ModelErrorKind {
  if (status === 401 || status === 403) return 'wrongKey';
  if (status === 402) return 'noBalance';
  if (status === 413) return 'tooLong';
  if (status === 429) return 'rateLimited';
  return status >= 500 ? 'serverError' : 'badRequest';
}

export function findErrorDetail(value: unknown): string {
  const body: unknown = Array.isArray(value) ? value[0] : value;
  const error = isRecord(body) ? body.error : null;
  const detail = isRecord(error) ? error.message : error;
  return typeof detail === 'string' ? cleanErrorDetail(detail) : '';
}

function readRetryAfterMs(headers: Headers): number | null {
  const delayMs = Number(headers.get('retry-after-ms') ?? Number.NaN);
  if (Number.isFinite(delayMs)) return delayMs;
  const header = headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return seconds * 1000;
  const time = Date.parse(header);
  return Number.isNaN(time) ? null : Math.max(0, time - Date.now());
}
