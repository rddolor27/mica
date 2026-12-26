import { type AppFailure, failApp, MAX_MESSAGE_LENGTH } from './appChannel.ts';

export async function readText(response: Response): Promise<string> {
  let text = '';
  for await (const part of readTextParts(response)) text += part;
  return text;
}

export async function* readTextParts(response: Response): AsyncGenerator<string> {
  if (!response.body) return;
  const decoder = new TextDecoder();
  let length = 0;
  for await (const bytes of response.body as AsyncIterable<Uint8Array>) {
    length += bytes.length;
    if (length > MAX_MESSAGE_LENGTH) throw new Error('The answer is too long.');
    yield decoder.decode(bytes, { stream: true });
  }
}

export function describeLostConnection(error: unknown): AppFailure {
  if (!(error instanceof Error)) return failApp('lost', String(error));
  const cause = error.cause instanceof Error ? error.cause.message : '';
  return failApp('lost', `No connection. ${cause === '' ? error.message : cause}`);
}
