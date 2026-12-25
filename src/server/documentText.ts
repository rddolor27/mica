import { once } from 'node:events';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';

const READING_LIMIT_MS = 30_000;
const MOST_MEMORY_MB = 1024;
const DOCUMENT = /\.(?:(?:doc|xls)[xm]|pdf)$/i;

const CLOSED_KINDS: Record<string, string> = {
  '.doc': 'an old Word file',
  '.xls': 'an old Excel file',
  '.xlsb': 'an Excel file in a special form',
  '.ppt': 'a PowerPoint file',
  '.pptx': 'a PowerPoint file',
  '.odt': 'an OpenDocument file',
  '.ods': 'an OpenDocument file',
};

export type DocumentText = { ok: true; text: string } | { ok: false; problem: string };

export type ReadingJob = { bytes: Uint8Array; isPdf: boolean };

let idleReader: Worker | null = null;
let lastReading: Promise<unknown> = Promise.resolve();

export function isDocument(name: string): boolean {
  return DOCUMENT.test(name);
}

export function findClosedKind(name: string): string | null {
  return CLOSED_KINDS[extname(name).toLowerCase()] ?? null;
}

export function readDocumentText(name: string, bytes: Buffer): Promise<DocumentText> {
  const job = { bytes, isPdf: /\.pdf$/i.test(name) };
  const reading = lastReading.then(() => readInWorker(job));
  lastReading = reading;
  return reading;
}

async function readInWorker(job: ReadingJob): Promise<DocumentText> {
  const reader = idleReader ?? startReader();
  idleReader = null;
  reader.ref();
  try {
    reader.postMessage(job);
    const [answer] = await once(reader, 'message', {
      signal: AbortSignal.timeout(READING_LIMIT_MS),
    });
    reader.unref();
    idleReader = reader;
    return answer;
  } catch (error) {
    await reader.terminate();
    return { ok: false, problem: describeReadingProblem(error) };
  }
}

function startReader(): Worker {
  return new Worker(new URL('documentWorker.ts', import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: MOST_MEMORY_MB },
  });
}

function describeReadingProblem(error: unknown): string {
  const { name, code } = error as { name?: string; code?: string };
  if (name === 'AbortError') {
    return `could not be read in ${READING_LIMIT_MS / 1000} seconds, so it was not opened.`;
  }
  if (code === 'ERR_WORKER_OUT_OF_MEMORY') return 'needs too much memory, so it was not opened.';
  console.error(error);
  return 'is damaged, so it cannot be opened.';
}
