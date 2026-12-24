import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { describeFileProblem, type Place, refuse, type Refusal } from './workFolder.ts';

const MAX_FILE_BYTES = 2_000_000;
const BYTE_ORDER_MARK = '\uFEFF';

export type TextFile = { text: string; lineBreak: '\n' | '\r\n'; startsWithMark: boolean };

export async function readTextFile({
  fullPath,
  path,
}: Place): Promise<({ ok: true } & TextFile) | Refusal> {
  try {
    const stats = await stat(fullPath);
    if (stats.isDirectory()) return refuse(`${path} is a folder, not a file.`);
    if (stats.size > MAX_FILE_BYTES) {
      return refuse(`${path} is too big. Files of up to ${MAX_FILE_BYTES / 1_000_000} MB can be opened.`);
    }
    return decodeText(path, await readFile(fullPath));
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}

export async function writeTextFile(
  { fullPath, path }: Place,
  { text, lineBreak, startsWithMark }: TextFile,
): Promise<{ ok: true } | Refusal> {
  try {
    await mkdir(dirname(fullPath), { recursive: true });
    const content = lineBreak === '\n' ? text : text.replaceAll('\n', lineBreak);
    await writeFile(fullPath, startsWithMark ? BYTE_ORDER_MARK + content : content);
    return { ok: true };
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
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
