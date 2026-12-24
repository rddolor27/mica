import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { setTimeout as wait } from 'node:timers/promises';
import type { RecipeFile } from '../engine.ts';

const RETRY_DELAY_MS = 2000;
const CLIENT_NAME = 'local-app';
const GONE_STATUSES = [404, 410];

export function readSizeBytes(filePath: string): number {
  return statSync(filePath, { throwIfNoEntry: false })?.size ?? 0;
}

export async function downloadFile(
  file: RecipeFile,
  filePath: string,
  signal: AbortSignal,
): Promise<string | null> {
  let savedBytes = readSizeBytes(filePath);
  while (savedBytes < file.sizeBytes) {
    const problem = await downloadRest(file, filePath, savedBytes, signal);
    const newSavedBytes = readSizeBytes(filePath);
    if (problem !== null) {
      if (newSavedBytes <= savedBytes) return problem;
      await wait(RETRY_DELAY_MS, undefined, { signal });
    }
    savedBytes = newSavedBytes;
  }
  return null;
}

export async function findDownloadDamage(
  file: RecipeFile,
  filePath: string,
  signal: AbortSignal,
): Promise<string | null> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash, { signal });
  if (hash.digest('hex') === file.sha256) return null;
  await rm(filePath);
  return `The file from ${readHost(file)} is not the one that Mica expects, so Mica deleted it. Nothing from it was opened. Try again, or use the official page.`;
}

export function readHost({ url }: Pick<RecipeFile, 'url'>): string {
  return new URL(url).hostname;
}

export function findPlace(file: RecipeFile): string {
  return file.place ?? join(file.id, readFileName(file));
}

export function readFileName({ url }: Pick<RecipeFile, 'url'>): string {
  return decodeURIComponent(new URL(url).pathname.split('/').at(-1) ?? '');
}

async function downloadRest(
  file: RecipeFile,
  filePath: string,
  savedBytes: number,
  signal: AbortSignal,
): Promise<string | null> {
  const { url, sizeBytes } = file;
  const host = readHost(file);
  try {
    const response = await fetch(url, {
      signal,
      headers: {
        'User-Agent': CLIENT_NAME,
        ...(savedBytes > 0 && { Range: `bytes=${savedBytes}-` }),
      },
    });
    const isRest = response.status === 206;
    const expectedBytes = isRest ? sizeBytes - savedBytes : sizeBytes;
    const problem = findAnswerProblem(response, expectedBytes, host);
    if (problem !== null || response.body === null) {
      await response.body?.cancel();
      return problem ?? `${host} sent an empty file.`;
    }
    await pipeline(
      Readable.fromWeb(response.body as ReadableStream),
      createWriteStream(filePath, { flags: isRest ? 'a' : 'w' }),
      { signal },
    );
    return null;
  } catch (error) {
    signal.throwIfAborted();
    return (error as NodeJS.ErrnoException).code === 'ENOSPC'
      ? 'The disk is full. Make room, then continue.'
      : `The connection to ${host} was lost. Check your internet, then continue.`;
  }
}

function findAnswerProblem(
  { ok, status, headers }: Response,
  expectedBytes: number,
  host: string,
): string | null {
  if (GONE_STATUSES.includes(status)) {
    return `This file is not on ${host} anymore. Use the official page.`;
  }
  if (!ok) return `${host} refused the download (code ${status}). Try again later.`;
  return Number(headers.get('content-length')) === expectedBytes
    ? null
    : `${host} has another file now than the one that Mica knows. Use the official page.`;
}
