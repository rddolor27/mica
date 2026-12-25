import { type CharacterMap, readCharacterMap, splitIntoCodes } from './characterMap.ts';
import {
  type Encoding,
  findEncoding,
  findUsualWidth,
  getStandardEncoding,
  readGlyphName,
  readSign,
  replacePrivateLetters,
} from './letters.ts';
import type { PdfFile } from './pdfFile.ts';
import { isKind, type PdfEntries, type PdfValue } from './pdfReader.ts';

const UNITS_PER_TEXT_SIZE = 1000;
const SPACE_CODE = 32;
const IS_SYMBOLIC = 4;
const SUBSET_MARK = /^[A-Z]{6}\+/;
const BUILT_IN_LETTER = /\bdup\s+(\d+)\s*\/(\S+)\s+put\b/g;
const TWO_BYTE_CODES = [{ byteCount: 2, first: 0, last: 0xffff }];
const UNICODE_CODES = /^Uni\w+-(?:UCS2|UTF16)-/;

export const UNKNOWN_LETTER = '\ufffd';

export type Glyph = { text: string; width: number; isWordSpace: boolean };

export type PdfFont = { readGlyphs(bytes: Buffer): Glyph[] };

export function openFont(file: PdfFile, entries: PdfEntries): PdfFont {
  const name = (file.readName(entries.get('BaseFont')) ?? '').replace(SUBSET_MARK, '');
  const texts = readTexts(file, entries.get('ToUnicode'));
  return file.readName(entries.get('Subtype')) === 'Type0'
    ? openLargeFont(file, entries, name, texts)
    : openSmallFont(file, entries, name, texts);
}

function readTexts(file: PdfFile, value: PdfValue | undefined): CharacterMap | null {
  const stream = file.readStream(value);
  const bytes = stream && file.decodeStream(stream);
  return bytes ? readCharacterMap(bytes) : null;
}

function openSmallFont(
  file: PdfFile,
  entries: PdfEntries,
  name: string,
  texts: CharacterMap | null,
): PdfFont {
  const letters = readSmallEncoding(file, entries, name);
  const widths = file.readNumbers(entries.get('Widths'));
  const firstCode = file.readNumber(entries.get('FirstChar')) ?? 0;
  const descriptor = file.readEntries(entries.get('FontDescriptor'));
  const missingWidth = file.readNumber(descriptor?.get('MissingWidth'));
  const [widthScale = 1 / UNITS_PER_TEXT_SIZE] = file.readNumbers(entries.get('FontMatrix'));
  const findWidth = (code: number) =>
    widths[code - firstCode] ??
    missingWidth ??
    (widths.length > 0 ? 0 : findUsualWidth(name, code));

  const glyphs = Array.from({ length: 256 }, (_, code) => ({
    text: chooseText(texts?.texts.get(code), letters[code], name),
    width: findWidth(code) * widthScale,
    isWordSpace: code === SPACE_CODE,
  }));
  return { readGlyphs: (bytes) => [...bytes].flatMap((code) => glyphs[code] ?? []) };
}

function chooseText(
  mapped: string | undefined,
  letter: string | null | undefined,
  fontName: string,
): string {
  const isUseful = mapped !== undefined && mapped !== '' && !/[\0\ufffd]/.test(mapped);
  const text = isUseful ? mapped : (letter ?? UNKNOWN_LETTER);
  return replacePrivateLetters(text, fontName);
}

function readSmallEncoding(file: PdfFile, entries: PdfEntries, fontName: string): Encoding {
  const value = file.resolve(entries.get('Encoding'));
  const named = isKind(value, 'name') ? value.text : null;
  const described = value instanceof Map ? value : null;
  const baseName = named ?? file.readName(described?.get('BaseEncoding'));
  const letters = [
    ...(findEncoding(baseName, fontName) ?? readBuiltInEncoding(file, entries, fontName)),
  ];
  let code = 0;
  for (const item of file.readList(described?.get('Differences'))) {
    const resolved = file.resolve(item);
    if (typeof resolved === 'number') code = resolved;
    else if (isKind(resolved, 'name')) {
      letters[code] = readGlyphName(resolved.text);
      code += 1;
    }
  }
  return letters;
}

function readBuiltInEncoding(file: PdfFile, entries: PdfEntries, fontName: string): Encoding {
  const descriptor = file.readEntries(entries.get('FontDescriptor'));
  const type1Program = file.readStream(descriptor?.get('FontFile'));
  const program = type1Program && file.decodeStream(type1Program);
  if (program) {
    const letters: Encoding = [];
    for (const [, code, name = ''] of program.toString('latin1').matchAll(BUILT_IN_LETTER)) {
      letters[Number(code)] = readGlyphName(name);
    }
    if (letters.length > 0) return letters;
  }
  if (readSign(fontName, SPACE_CODE) !== null) {
    return Array.from({ length: 256 }, (_, code) =>
      code === SPACE_CODE ? ' ' : readSign(fontName, code),
    );
  }
  const flags = file.readNumber(descriptor?.get('Flags')) ?? 0;
  const isEmbedded = ['FontFile', 'FontFile2', 'FontFile3'].some((key) => descriptor?.has(key));
  return isEmbedded && (flags & IS_SYMBOLIC) !== 0 ? [] : getStandardEncoding();
}

function openLargeFont(
  file: PdfFile,
  entries: PdfEntries,
  name: string,
  texts: CharacterMap | null,
): PdfFont {
  const [descendant] = file.readList(entries.get('DescendantFonts'));
  const characters = file.readEntries(descendant);
  const encodingName = file.readName(entries.get('Encoding')) ?? '';
  const encoding = readTexts(file, entries.get('Encoding'));
  const codeSpaces = [
    encoding?.codeSpaces,
    encodingName.startsWith('Identity') || UNICODE_CODES.test(encodingName)
      ? TWO_BYTE_CODES
      : texts?.codeSpaces,
  ].find((spaces) => spaces !== undefined && spaces.length > 0);
  const widths = readLargeWidths(file, characters?.get('W'));
  const usualWidth = file.readNumber(characters?.get('DW')) ?? UNITS_PER_TEXT_SIZE;

  return {
    readGlyphs: (bytes) =>
      splitIntoCodes(bytes, codeSpaces ?? TWO_BYTE_CODES).map((code) => {
        const letter = UNICODE_CODES.test(encodingName) ? String.fromCharCode(code) : null;
        const width = widths.get(findCharacter(encoding, code)) ?? usualWidth;
        return {
          text: chooseText(texts?.texts.get(code), letter, name),
          width: width / UNITS_PER_TEXT_SIZE,
          isWordSpace: false,
        };
      }),
  };
}

function findCharacter(encoding: CharacterMap | null, code: number): number {
  const range = encoding?.characterRanges.find(({ first, last }) => code >= first && code <= last);
  return range ? range.firstCharacter + code - range.first : code;
}

function readLargeWidths(file: PdfFile, value: PdfValue | undefined): Map<number, number> {
  const widths = new Map<number, number>();
  const items = file.readList(value).map((item) => file.resolve(item));
  for (let index = 0; index < items.length; ) {
    const first = items[index];
    const next = items[index + 1];
    if (typeof first !== 'number') return widths;
    if (Array.isArray(next)) {
      for (const [offset, width] of file.readNumbers(next).entries()) widths.set(first + offset, width);
      index += 2;
      continue;
    }
    const width = items[index + 2];
    if (typeof next !== 'number' || typeof width !== 'number') return widths;
    for (let code = first; code <= Math.min(next, first + 0xffff); code++) widths.set(code, width);
    index += 3;
  }
  return widths;
}
