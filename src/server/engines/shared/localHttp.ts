import { request as openRequest } from 'node:http';
import { text as readText } from 'node:stream/consumers';
import { isRecord, parseJson, type JsonRecord } from '../../providers/shared/answerParts.ts';
import { joinAnswerPieces } from './answerPieces.ts';

const PIECES_TYPE = 'text/event-stream';

export type LocalResponse = { status: number; value: unknown };

export const getLocally = (url: string, signal: AbortSignal) =>
  requestLocally('GET', url, undefined, signal);

export const postLocally = (url: string, body: unknown, signal: AbortSignal) =>
  requestLocally('POST', url, JSON.stringify(body), signal);

export function readBody({ status, value }: LocalResponse): JsonRecord | null {
  return status === 200 && isRecord(value) ? value : null;
}

export function wasNothingListening(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ECONNREFUSED';
}

function requestLocally(
  method: 'GET' | 'POST',
  url: string,
  body: string | undefined,
  signal: AbortSignal,
): Promise<LocalResponse> {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    const request = openRequest(url, { method, headers, agent: false, signal }, (response) => {
      readText(response).then(
        (text) =>
          resolve(
            response.headers['content-type']?.startsWith(PIECES_TYPE)
              ? joinAnswerPieces(text)
              : { status: response.statusCode ?? 0, value: parseJson(text) },
          ),
        reject,
      );
    });
    request.on('error', reject);
    request.end(body);
  });
}
