import { findPort } from '../server/port.ts';
import type { HarnessEvent } from '../shared/events.ts';
import type { LiveAnswer } from '../shared/liveAnswer.ts';

const MICA_ADDRESS = `http://127.0.0.1:${findPort()}`;

export const NO_ANSWER_TEXT = 'Mica does not answer. Open Mica first, then try again.';

export type Reply<T> = { ok: true; value: T } | { ok: false; message: string };

export type MicaNews =
  | { kind: 'caughtUp' }
  | { kind: 'event'; event: HarnessEvent }
  | { kind: 'liveAnswer'; answer: LiveAnswer };

export async function askMica<T>(path: string, body?: unknown): Promise<Reply<T>> {
  try {
    const response = await fetch(MICA_ADDRESS + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Origin: MICA_ADDRESS },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    return response.ok ? { ok: true, value } : { ok: false, message: value.message };
  } catch {
    return { ok: false, message: NO_ANSWER_TEXT };
  }
}

export async function* followMica(
  lastSeenSeq: number,
  signal: AbortSignal,
): AsyncGenerator<MicaNews> {
  try {
    const headers = { 'Last-Event-ID': String(lastSeenSeq) };
    const { body } = await fetch(`${MICA_ADDRESS}/api/events`, { headers, signal });
    let unfinishedBlock = '';
    for await (const piece of body?.pipeThrough(new TextDecoderStream()) ?? []) {
      const blocks = (unfinishedBlock + piece).split('\n\n');
      unfinishedBlock = blocks.pop() ?? '';
      yield* blocks.flatMap(readNews);
    }
  } catch {
    return;
  }
}

function readNews(block: string): MicaNews[] {
  const fields = new Map(
    block.split('\n').map((line) => {
      const [name = '', ...rest] = line.split(': ');
      return [name, rest.join(': ')];
    }),
  );
  const data = fields.get('data');
  if (data === undefined) return [];
  switch (fields.get('event')) {
    case undefined:
      return [{ kind: 'event', event: JSON.parse(data) }];
    case 'liveAnswer':
      return [{ kind: 'liveAnswer', answer: JSON.parse(data) }];
    default:
      return [{ kind: 'caughtUp' }];
  }
}
