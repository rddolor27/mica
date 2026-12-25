import { UnreadableFile } from '../officeFiles/unreadableFile.ts';
import { PdfFile } from './pdfFile.ts';
import { UNKNOWN_LETTER } from './pdfFont.ts';
import { arrangeText } from './pdfLayout.ts';
import { PageReader } from './pdfPage.ts';

const HIGHEST_UNKNOWN_SHARE = 0.2;
const NO_TEXT = '(There is no text on this page. It may be a picture.)';
const CONTROL_LETTERS = /[\0-\x08\x0b-\x1f\x7f]/g;

export function readPdfText(bytes: Buffer): string {
  const file = new PdfFile(bytes);
  const reader = new PageReader(file);
  const pages = file.listPages().map((page) => {
    const { pieces, hasPictures } = reader.readPage(page);
    return { text: arrangeText(pieces).replace(CONTROL_LETTERS, ''), hasPictures };
  });
  const allText = pages.map(({ text }) => text).join('');
  if (allText === '') {
    throw new UnreadableFile(
      'has no text that can be read. It may be a scan. Use a file with real text.',
    );
  }
  const unknownCount = allText.split(UNKNOWN_LETTER).length - 1;
  if (unknownCount > HIGHEST_UNKNOWN_SHARE * allText.length) {
    throw new UnreadableFile(
      'does not say which letters its signs stand for, so its text cannot be read. Use the original file.',
    );
  }
  const notes = [
    pages.some(({ hasPictures }) => hasPictures) && 'Pictures are left out.',
    unknownCount > 0 && `Letters that could not be read: ${unknownCount}, shown as ${UNKNOWN_LETTER}.`,
  ].filter((note) => note !== false);
  return [
    ...(notes.length > 0 ? [`(${notes.join(' ')})`] : []),
    ...pages.map(({ text, hasPictures }, index) => {
      const mark = `--- Page ${index + 1}${hasPictures ? ', with pictures' : ''} ---\n`;
      return (pages.length > 1 ? mark : '') + (text === '' ? NO_TEXT : text);
    }),
  ].join('\n\n');
}
