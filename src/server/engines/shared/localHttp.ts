import { type IncomingMessage, request as openRequest } from 'node:http';
import { text as readText } from 'node:stream/consumers';
import { isRecord, parseJson, type JsonRecord } from '../../providers/shared/answerParts.ts';
import { joinAnswerPieces } from './answerPieces.ts';

const PIECES_TYPE = 'text/event-stream';

type Method = 'GET' | 'POST' | 'DELETE';

export type LocalResponse = { status: number; value: unknown };

export const getLocally = (url: string, signal: AbortSignal) =>
  requestLocally('GET', url, undefined, signal);

export const postLocally = (url: string, body: unknown, signal: AbortSignal) =>
  requestLocally('POST', url, JSON.stringify(body), signal);

export const deleteLocally = (url: string, body: unknown, signal: AbortSignal) =>
  requestLocally('DELETE', url, JSON.stringify(body), signal);

export async function* postForLines(
  url: string,
  body: unknown,
  signal: AbortSignal,
): AsyncGenerator<unknown> {
  const response = await openLocally('POST', url, JSON.stringify(body), signal);
  let unfinishedLine = '';
  for await (const piece of response.setEncoding('utf8')) {
    const lines = (unfinishedLine + piece).split('\n');
    unfinishedLine = lines.pop() ?? '';
    yield* lines.map(parseJson);
  }
  if (unfinishedLine) yield parseJson(unfinishedLine);
}

export function readBody({ status, value }: LocalResponse): JsonRecord | null {
  return status === 200 && isRecord(value) ? value : null;
}

export function wasNothingListening(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ECONNREFUSED';
}

async function requestLocally(
  method: Method,
  url: string,
  body: string | undefined,
  signal: AbortSignal,
): Promise<LocalResponse> {
  const response = await openLocally(method, url, body, signal);
  const text = await readText(response);
  return response.headers['content-type']?.startsWith(PIECES_TYPE)
    ? joinAnswerPieces(text)
    : { status: response.statusCode ?? 0, value: parseJson(text) };
}

function openLocally(
  method: Method,
  url: string,
  body: string | undefined,
  signal: AbortSignal,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(body !== undefined && { 'Content-Length': Buffer.byteLength(body) }),
    };
    const request = openRequest(url, { method, headers, agent: false, signal }, resolve);
    request.on('error', reject);
    request.end(body);
  });
}
