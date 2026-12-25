import { constants, inflateRawSync, inflateSync } from 'node:zlib';
import { failAsTooBig } from '../officeFiles/unreadableFile.ts';

const MAX_UNPACKED_BYTES = 60_000_000;
const ZLIB_HEADER_BYTES = 2;
const LZW_CLEAR = 256;
const LZW_END = 257;
const LZW_MAX_BITS = 12;
const NOTHING = Buffer.alloc(0);

export type FilterSettings = {
  predictor: number;
  columns: number;
  colors: number;
  bitsPerComponent: number;
  earlyChange: number;
};

export function decodeBytes(
  bytes: Buffer,
  filterName: string,
  settings: FilterSettings,
): Buffer | null {
  switch (filterName) {
    case 'FlateDecode':
    case 'Fl':
      return undoPredictor(inflate(bytes), settings);
    case 'LZWDecode':
    case 'LZW':
      return undoPredictor(unpackLzw(bytes, settings.earlyChange), settings);
    case 'ASCII85Decode':
    case 'A85':
      return readAscii85(bytes);
    case 'ASCIIHexDecode':
    case 'AHx':
      return readHex(bytes);
    case 'RunLengthDecode':
    case 'RL':
      return unpackRuns(bytes);
    default:
      return null;
  }
}

function inflate(bytes: Buffer): Buffer {
  const options = { maxOutputLength: MAX_UNPACKED_BYTES, finishFlush: constants.Z_SYNC_FLUSH };
  try {
    return inflateSync(bytes, options);
  } catch (error) {
    if (isTooBig(error)) failAsTooBig();
  }
  try {
    return inflateRawSync(bytes.subarray(ZLIB_HEADER_BYTES), options);
  } catch (error) {
    if (isTooBig(error)) failAsTooBig();
    return Buffer.alloc(0);
  }
}

function isTooBig(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ERR_BUFFER_TOO_LARGE';
}

function undoPredictor(bytes: Buffer, settings: FilterSettings): Buffer {
  const { predictor, columns, colors, bitsPerComponent } = settings;
  if (predictor < 2) return bytes;
  const pixelBytes = Math.max(1, (colors * bitsPerComponent) >> 3);
  const rowBytes = Math.ceil((columns * colors * bitsPerComponent) / 8);
  return predictor === 2
    ? undoRowDifferences(bytes, rowBytes, pixelBytes)
    : undoPngRows(bytes, rowBytes, pixelBytes);
}

function undoRowDifferences(bytes: Buffer, rowBytes: number, pixelBytes: number): Buffer {
  const result = Buffer.from(bytes);
  for (const [index, byte] of bytes.entries()) {
    if (index % rowBytes >= pixelBytes) {
      result[index] = byte + (result[index - pixelBytes] ?? 0);
    }
  }
  return result;
}

function undoPngRows(bytes: Buffer, rowBytes: number, pixelBytes: number): Buffer {
  const rowCount = Math.ceil(bytes.length / (rowBytes + 1));
  const result = Buffer.alloc(rowCount * rowBytes);
  for (let row = 0; row < rowCount; row++) {
    const start = row * (rowBytes + 1);
    const kind = bytes[start];
    const rowStart = row * rowBytes;
    for (let column = 0; column < rowBytes; column++) {
      const at = rowStart + column;
      const left = column >= pixelBytes ? (result[at - pixelBytes] ?? 0) : 0;
      const above = row > 0 ? (result[at - rowBytes] ?? 0) : 0;
      const aboveLeft =
        row > 0 && column >= pixelBytes ? (result[at - rowBytes - pixelBytes] ?? 0) : 0;
      const guess = guessByte(kind, left, above, aboveLeft);
      result[at] = (bytes[start + 1 + column] ?? 0) + guess;
    }
  }
  return result;
}

function guessByte(
  kind: number | undefined,
  left: number,
  above: number,
  aboveLeft: number,
): number {
  switch (kind) {
    case 1:
      return left;
    case 2:
      return above;
    case 3:
      return (left + above) >> 1;
    case 4:
      return findNearest(left, above, aboveLeft);
    default:
      return 0;
  }
}

function findNearest(left: number, above: number, aboveLeft: number): number {
  const target = left + above - aboveLeft;
  const [toLeft, toAbove, toAboveLeft] = [left, above, aboveLeft].map((value) =>
    Math.abs(target - value),
  ) as [number, number, number];
  if (toLeft <= toAbove && toLeft <= toAboveLeft) return left;
  return toAbove <= toAboveLeft ? above : aboveLeft;
}

function unpackLzw(bytes: Buffer, earlyChange: number): Buffer {
  const parts: Buffer[] = [];
  let byteCount = 0;
  let words: Buffer[] = [];
  let previous: Buffer = NOTHING;
  let bitPosition = 0;
  let codeBits = 9;
  const forgetWords = () => {
    words = Array.from({ length: LZW_END + 1 }, (_, code) => Buffer.from([code & 0xff]));
    previous = NOTHING;
    codeBits = 9;
  };
  forgetWords();
  while (bitPosition + codeBits <= bytes.length * 8) {
    const code = readBits(bytes, bitPosition, codeBits);
    bitPosition += codeBits;
    if (code === LZW_END) break;
    if (code === LZW_CLEAR) {
      forgetWords();
      continue;
    }
    const word: Buffer = words[code] ?? Buffer.concat([previous, previous.subarray(0, 1)]);
    if (word.length === 0) break;
    if (previous.length > 0) words.push(Buffer.concat([previous, word.subarray(0, 1)]));
    parts.push(word);
    byteCount += word.length;
    if (byteCount > MAX_UNPACKED_BYTES) failAsTooBig();
    previous = word;
    if (words.length + earlyChange >= 2 ** codeBits && codeBits < LZW_MAX_BITS) codeBits += 1;
  }
  return Buffer.concat(parts);
}

function readBits(bytes: Buffer, position: number, count: number): number {
  let value = 0;
  for (let bit = position; bit < position + count; bit++) {
    value = (value << 1) | (((bytes[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1);
  }
  return value;
}

function readAscii85(bytes: Buffer): Buffer {
  const [text = ''] = bytes.toString('latin1').replace(/^\s*<~/, '').split('~');
  const result: number[] = [];
  let digits: number[] = [];
  for (const letter of text.replace(/\s/g, '')) {
    if (letter === 'z' && digits.length === 0) {
      result.push(0, 0, 0, 0);
      continue;
    }
    digits.push(letter.charCodeAt(0) - 33);
    if (digits.length === 5) {
      result.push(...readGroup85(digits));
      digits = [];
    }
  }
  if (digits.length > 1) {
    const filled = [...digits, 84, 84, 84, 84].slice(0, 5);
    result.push(...readGroup85(filled).slice(0, digits.length - 1));
  }
  return Buffer.from(result);
}

function readGroup85(digits: number[]): number[] {
  const value = digits.reduce((total, digit) => total * 85 + digit, 0);
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) & 0xff);
}

function readHex(bytes: Buffer): Buffer {
  const [text = ''] = bytes.toString('latin1').split('>');
  const digits = text.replace(/[^\da-f]/gi, '');
  return Buffer.from(digits.length % 2 === 0 ? digits : `${digits}0`, 'hex');
}

function unpackRuns(bytes: Buffer): Buffer {
  const parts: Buffer[] = [];
  let position = 0;
  while (position < bytes.length) {
    const length = bytes[position] ?? 128;
    if (length === 128) break;
    if (length < 128) {
      parts.push(bytes.subarray(position + 1, position + length + 2));
      position += length + 2;
    } else {
      parts.push(Buffer.alloc(257 - length, bytes[position + 1]));
      position += 2;
    }
  }
  return Buffer.concat(parts);
}
