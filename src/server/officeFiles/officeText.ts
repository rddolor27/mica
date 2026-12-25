import { findMainPart, openArchive } from './archive.ts';
import { readExcelText } from './excelText.ts';
import { UnreadableFile } from './unreadableFile.ts';
import { readWordText } from './wordText.ts';

const OLD_OR_LOCKED_MARK = 0xe011cfd0;

export function readOfficeText(bytes: Buffer): string {
  if (bytes.length >= 4 && bytes.readUInt32LE(0) === OLD_OR_LOCKED_MARK) {
    throw new UnreadableFile('is locked with a password, or it is in an old form.');
  }
  const archive = openArchive(bytes);
  const mainFolder = findMainPart(archive).split('/')[0];
  return mainFolder === 'xl' ? readExcelText(archive) : readWordText(archive);
}
