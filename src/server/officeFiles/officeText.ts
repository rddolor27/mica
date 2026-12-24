import { findMainPart, openArchive } from './archive.ts';
import { readExcelText } from './excelText.ts';
import { UnreadableFile } from './unreadableFile.ts';
import { readWordText } from './wordText.ts';

const OLD_OR_LOCKED_MARK = 0xe011cfd0;

export function readOfficeText(
  bytes: Buffer,
): { ok: true; text: string } | { ok: false; problem: string } {
  if (bytes.length >= 4 && bytes.readUInt32LE(0) === OLD_OR_LOCKED_MARK) {
    return { ok: false, problem: 'is locked with a password, or it is in an old form.' };
  }
  try {
    const archive = openArchive(bytes);
    const mainFolder = findMainPart(archive).split('/')[0];
    return { ok: true, text: mainFolder === 'xl' ? readExcelText(archive) : readWordText(archive) };
  } catch (error) {
    if (error instanceof UnreadableFile) return { ok: false, problem: error.message };
    throw error;
  }
}
