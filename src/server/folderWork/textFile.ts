import { createHash } from 'node:crypto';
import { readFileSync, type Stats, statSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { describeFileProblem, type Place, refuse, type Refusal } from './workFolder.ts';

const MAX_FILE_BYTES = 2_000_000;
export const BYTE_ORDER_MARK = '\uFEFF';

export type TextFile = { text: string; lineBreak: '\n' | '\r\n'; startsWithMark: boolean };

export async function readTextFile({
  fullPath,
  path,
}: Place): Promise<({ ok: true } & TextFile) | Refusal> {
  try {
    return refuseUnreadable(path, await stat(fullPath)) ?? decodeText(path, await readFile(fullPath));
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}

export function readTextFileAtOnce({ fullPath, path }: Place): ({ ok: true } & TextFile) | Refusal {
  try {
    return refuseUnreadable(path, statSync(fullPath)) ?? decodeText(path, readFileSync(fullPath));
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}

export async function writeTextFile(
  { fullPath, path }: Place,
  file: TextFile,
): Promise<{ ok: true } | Refusal> {
  try {
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, encodeText(file));
    return { ok: true };
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}

export function encodeText({ text, lineBreak, startsWithMark }: TextFile): string {
  const content = lineBreak === '\n' ? text : text.replaceAll('\n', lineBreak);
  return startsWithMark ? BYTE_ORDER_MARK + content : content;
}

export function findFingerprint(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

function refuseUnreadable(path: string, stats: Stats): Refusal | null {
  if (stats.isDirectory()) return refuse(`${path} is a folder, not a file.`);
  return stats.size > MAX_FILE_BYTES
    ? refuse(`${path} is too big. Files of up to ${MAX_FILE_BYTES / 1_000_000} MB can be opened.`)
    : null;
}

function decodeText(path: string, bytes: Buffer): ({ ok: true } & TextFile) | Refusal {
  if (bytes.includes(0)) return refuse(`${path} is not a text file, so it cannot be opened here.`);
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    const startsWithMark = decoded.startsWith(BYTE_ORDER_MARK);
    const text = startsWithMark ? decoded.slice(1) : decoded;
    const usesOnlyWindowsBreaks = text.includes('\r\n') && !/(?<!\r)\n/.test(text);
    return usesOnlyWindowsBreaks
      ? { ok: true, text: text.replaceAll('\r\n', '\n'), lineBreak: '\r\n', startsWithMark }
      : { ok: true, text, lineBreak: '\n', startsWithMark };
  } catch {
    return refuse(`${path} is not saved as UTF-8 text, so it cannot be opened here.`);
  }
}
