import { parentPort } from 'node:worker_threads';
import type { DocumentText, ReadingJob } from './documentText.ts';
import { readOfficeText } from './officeFiles/officeText.ts';
import { UnreadableFile } from './officeFiles/unreadableFile.ts';
import { readPdfText } from './pdfFiles/pdfText.ts';

parentPort?.on('message', (job: ReadingJob) => parentPort?.postMessage(readDocument(job)));

function readDocument({ bytes, isPdf }: ReadingJob): DocumentText {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    return { ok: true, text: isPdf ? readPdfText(file) : readOfficeText(file) };
  } catch (error) {
    if (error instanceof UnreadableFile) return { ok: false, problem: error.message };
    throw error;
  }
}
