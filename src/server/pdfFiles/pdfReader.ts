import { failAsDamaged } from '../officeFiles/unreadableFile.ts';

export type PdfName = { kind: 'name'; text: string };
export type PdfRef = { kind: 'ref'; id: number };
export type PdfWord = { kind: 'word'; text: string };
export type PdfEntries = Map<string, PdfValue>;
export type PdfStream = { kind: 'stream'; entries: PdfEntries; bytes: Buffer };
export type PdfValue =
  | null
  | boolean
  | number
  | Buffer
  | PdfValue[]
  | PdfEntries
  | PdfName
  | PdfRef
  | PdfWord
  | PdfStream;

const MAX_DEPTH = 60;
const SLASH = 0x2f;
const BACKSLASH = 0x5c;
const PERCENT = 0x25;
const OPEN_ROUND = 0x28;
const CLOSE_ROUND = 0x29;
const OPEN_SQUARE = 0x5b;
const LESS = 0x3c;
const GREATER = 0x3e;
const LINE_FEED = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const SPACES = new Set([0x00, 0x09, LINE_FEED, 0x0c, CARRIAGE_RETURN, 0x20]);
const DELIMITERS = new Set(Buffer.from('()<>[]{}/%'));
const NUMBER = /^[+-]*(?:\d+\.?\d*|\.\d+)/;
const ESCAPED: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };

export function isKind<K extends 'name' | 'ref' | 'word' | 'stream'>(
  value: PdfValue | undefined,
  kind: K,
): value is Extract<PdfValue, { kind: K }> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    (value as { kind: string }).kind === kind
  );
}

export class PdfReader {
  readonly #bytes: Buffer;
  #position: number;

  constructor(bytes: Buffer, position = 0) {
    this.#bytes = bytes;
    this.#position = position;
  }

  get position(): number {
    return this.#position;
  }

  set position(position: number) {
    this.#position = position;
  }

  readValueOrRef(): PdfValue | undefined {
    const value = this.readValue();
    if (typeof value !== 'number') return value;
    const { position } = this;
    const generation = this.readValue();
    if (typeof generation === 'number' && this.#readsWord('R')) return { kind: 'ref', id: value };
    this.#position = position;
    return value;
  }

  readValue(depth = 0): PdfValue | undefined {
    if (depth > MAX_DEPTH) failAsDamaged();
    this.#skipSpaces();
    const byte = this.#bytes[this.#position];
    switch (byte) {
      case undefined:
        return undefined;
      case SLASH:
        return this.#readName();
      case OPEN_ROUND:
        return this.#readText();
      case OPEN_SQUARE:
        this.#position += 1;
        return this.#readItems(']', depth);
      case LESS:
        if (this.#bytes[this.#position + 1] !== LESS) return this.#readHexText();
        this.#position += 2;
        return toEntries(this.#readItems('>>', depth));
      case GREATER:
        this.#position += this.#bytes[this.#position + 1] === GREATER ? 2 : 1;
        return { kind: 'word', text: '>>' };
      default:
        return this.#readNumberOrWord(byte);
    }
  }

  #readsWord(text: string): boolean {
    const value = this.readValue();
    return isKind(value, 'word') && value.text === text;
  }

  #readItems(end: string, depth: number): PdfValue[] {
    const items: PdfValue[] = [];
    while (true) {
      const { position } = this;
      const item = this.readValue(depth + 1);
      if (item === undefined) return items;
      if (!isKind(item, 'word')) items.push(item);
      else if (item.text === end) return items;
      else if (item.text === 'R') items.push(toRef(items.splice(-2)));
      else if (item.text === 'endobj' || item.text === 'stream') {
        this.#position = position;
        return items;
      }
    }
  }

  #readNumberOrWord(firstByte: number): PdfValue {
    const start = this.#position;
    if (DELIMITERS.has(firstByte)) {
      this.#position += 1;
      return { kind: 'word', text: String.fromCharCode(firstByte) };
    }
    while (this.#isInWord()) this.#position += 1;
    const text = this.#bytes.toString('latin1', start, this.#position);
    const [digits] = NUMBER.exec(text) ?? [];
    if (digits !== undefined) return toNumber(digits);
    if (text === 'true' || text === 'false') return text === 'true';
    return text === 'null' ? null : { kind: 'word', text };
  }

  #readName(): PdfName {
    this.#position += 1;
    const start = this.#position;
    while (this.#isInWord()) this.#position += 1;
    const text = this.#bytes.toString('latin1', start, this.#position);
    return {
      kind: 'name',
      text: text.replace(/#([\da-f]{2})/gi, (_, code: string) =>
        String.fromCharCode(Number.parseInt(code, 16)),
      ),
    };
  }

  #readText(): Buffer {
    const bytes: number[] = [];
    let openCount = 1;
    this.#position += 1;
    while (true) {
      const byte = this.#bytes[this.#position];
      this.#position += 1;
      if (byte === undefined) return Buffer.from(bytes);
      if (byte === BACKSLASH) {
        bytes.push(...this.#readEscape());
        continue;
      }
      if (byte === OPEN_ROUND) openCount += 1;
      if (byte === CLOSE_ROUND) openCount -= 1;
      if (openCount === 0) return Buffer.from(bytes);
      bytes.push(byte);
    }
  }

  #readEscape(): number[] {
    const [octal] = /^[0-7]{1,3}/.exec(this.#peek(3)) ?? [];
    if (octal !== undefined) {
      this.#position += octal.length;
      return [Number.parseInt(octal, 8) & 0xff];
    }
    const [lineBreak] = /^(?:\r\n|\r|\n)/.exec(this.#peek(2)) ?? [];
    if (lineBreak !== undefined) {
      this.#position += lineBreak.length;
      return [];
    }
    const letter = this.#peek(1);
    this.#position += 1;
    return letter === '' ? [] : [ESCAPED[letter] ?? letter.charCodeAt(0)];
  }

  #readHexText(): Buffer {
    const end = this.#bytes.indexOf(GREATER, this.#position);
    const last = end === -1 ? this.#bytes.length : end;
    const digits = this.#bytes
      .toString('latin1', this.#position + 1, last)
      .replace(/[^\da-f]/gi, '');
    this.#position = last + 1;
    return Buffer.from(digits.length % 2 === 0 ? digits : `${digits}0`, 'hex');
  }

  #peek(count: number): string {
    return this.#bytes.toString('latin1', this.#position, this.#position + count);
  }

  #isInWord(): boolean {
    const byte = this.#bytes[this.#position];
    return byte !== undefined && !SPACES.has(byte) && !DELIMITERS.has(byte);
  }

  #skipSpaces(): void {
    while (true) {
      const byte = this.#bytes[this.#position];
      if (byte === undefined) return;
      if (byte === PERCENT) this.#skipLine();
      else if (SPACES.has(byte)) this.#position += 1;
      else return;
    }
  }

  #skipLine(): void {
    while (true) {
      const byte = this.#bytes[this.#position];
      if (byte === undefined || byte === LINE_FEED || byte === CARRIAGE_RETURN) return;
      this.#position += 1;
    }
  }
}

function toNumber(digits: string): number {
  const size = Number(digits.replace(/^[+-]+/, ''));
  return digits.startsWith('-') ? -size : size;
}

function toRef([id]: PdfValue[]): PdfValue {
  return typeof id === 'number' ? { kind: 'ref', id } : null;
}

function toEntries(items: PdfValue[]): PdfEntries {
  const entries: PdfEntries = new Map();
  let key: string | null = null;
  for (const item of items) {
    if (key !== null) {
      entries.set(key, item);
      key = null;
    } else if (isKind(item, 'name')) key = item.text;
  }
  return entries;
}
