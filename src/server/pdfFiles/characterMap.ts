import { isKind, PdfReader, type PdfValue } from './pdfReader.ts';

const MAX_RANGE = 0xffff;
const LONGEST_CODE_BYTES = 4;

type CodeSpace = { byteCount: number; first: number; last: number };
type CharacterRange = { first: number; last: number; firstCharacter: number };

export type CharacterMap = {
  codeSpaces: CodeSpace[];
  texts: Map<number, string>;
  characterRanges: CharacterRange[];
};

export function readCharacterMap(bytes: Buffer): CharacterMap {
  const map: CharacterMap = { codeSpaces: [], texts: new Map(), characterRanges: [] };
  const reader = new PdfReader(bytes);
  let operands: PdfValue[] = [];
  while (true) {
    const value = reader.readValue();
    if (value === undefined) return map;
    if (!isKind(value, 'word')) {
      operands.push(value);
      continue;
    }
    takeOver(map, value.text, operands);
    operands = [];
  }
}

export function splitIntoCodes(bytes: Buffer, codeSpaces: CodeSpace[]): number[] {
  const codes: number[] = [];
  let position = 0;
  while (position < bytes.length) {
    const byteCount = findCodeLength(bytes, position, codeSpaces);
    codes.push(readNumber(bytes.subarray(position, position + byteCount)));
    position += byteCount;
  }
  return codes;
}

function findCodeLength(bytes: Buffer, position: number, codeSpaces: CodeSpace[]): number {
  for (let byteCount = 1; byteCount <= LONGEST_CODE_BYTES; byteCount++) {
    const code = readNumber(bytes.subarray(position, position + byteCount));
    const fits = codeSpaces.some(
      (space) => space.byteCount === byteCount && code >= space.first && code <= space.last,
    );
    if (fits) return byteCount;
  }
  return Math.min(...codeSpaces.map(({ byteCount }) => byteCount));
}

function takeOver(map: CharacterMap, word: string, operands: PdfValue[]): void {
  switch (word) {
    case 'endcodespacerange':
      for (const [first, last] of inGroups(operands, 2)) {
        if (!Buffer.isBuffer(first) || !Buffer.isBuffer(last)) continue;
        map.codeSpaces.push({
          byteCount: first.length,
          first: readNumber(first),
          last: readNumber(last),
        });
      }
      break;
    case 'endbfchar':
      for (const [code, text] of inGroups(operands, 2)) {
        if (Buffer.isBuffer(code) && Buffer.isBuffer(text)) {
          map.texts.set(readNumber(code), readUtf16(text));
        }
      }
      break;
    case 'endbfrange':
      for (const [first, last, texts] of inGroups(operands, 3)) {
        if (Buffer.isBuffer(first) && Buffer.isBuffer(last)) {
          addTexts(map.texts, readNumber(first), readNumber(last), texts);
        }
      }
      break;
    case 'endcidrange':
      for (const [first, last, firstCharacter] of inGroups(operands, 3)) {
        if (!Buffer.isBuffer(first) || !Buffer.isBuffer(last)) continue;
        if (typeof firstCharacter !== 'number') continue;
        map.characterRanges.push({
          first: readNumber(first),
          last: readNumber(last),
          firstCharacter,
        });
      }
      break;
    case 'endcidchar':
      for (const [code, firstCharacter] of inGroups(operands, 2)) {
        if (!Buffer.isBuffer(code) || typeof firstCharacter !== 'number') continue;
        map.characterRanges.push({
          first: readNumber(code),
          last: readNumber(code),
          firstCharacter,
        });
      }
  }
}

function addTexts(
  texts: Map<number, string>,
  first: number,
  last: number,
  target: PdfValue | undefined,
): void {
  const count = Math.min(last - first, MAX_RANGE) + 1;
  if (Array.isArray(target)) {
    for (const [index, text] of target.slice(0, count).entries()) {
      if (Buffer.isBuffer(text)) texts.set(first + index, readUtf16(text));
    }
    return;
  }
  if (!Buffer.isBuffer(target)) return;
  const firstText = readUtf16(target);
  const start = firstText.slice(0, -1);
  const lastUnit = firstText.charCodeAt(firstText.length - 1);
  for (let index = 0; index < count; index++) {
    texts.set(first + index, start + String.fromCharCode(lastUnit + index));
  }
}

function inGroups(values: PdfValue[], size: number): PdfValue[][] {
  return Array.from({ length: Math.floor(values.length / size) }, (_, index) =>
    values.slice(index * size, (index + 1) * size),
  );
}

function readNumber(bytes: Buffer): number {
  return bytes.reduce((total, byte) => total * 256 + byte, 0);
}

export function readUtf16(bytes: Buffer): string {
  if (bytes.length === 1) return String.fromCharCode(bytes[0] ?? 0);
  return Buffer.from(bytes.subarray(0, bytes.length & ~1)).swap16().toString('utf16le');
}
