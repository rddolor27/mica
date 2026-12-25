import { UnreadableFile } from '../officeFiles/unreadableFile.ts';
import { decodeBytes, type FilterSettings } from './pdfFilters.ts';
import {
  isKind,
  type PdfEntries,
  PdfReader,
  type PdfStream,
  type PdfValue,
} from './pdfReader.ts';

const HEADER_AREA_BYTES = 1024;
const MAX_REF_STEPS = 20;
const MAX_PAGES = 3000;
const OBJECT_START = /\b(\d{1,10})\s+\d{1,5}\s+obj\b|\/ObjStm\b/g;
const STREAM_START = /^\s*stream(?:\r\n|\n|\r)?/;
const STREAM_END = /^\s*endstream/;
const INHERITED = ['Resources'];

type ObjectPlace = { bytes: Buffer; start: number; order: number };

export class PdfFile {
  readonly #bytes: Buffer;
  readonly #places = new Map<number, ObjectPlace>();
  readonly #values = new Map<number, PdfValue>();

  constructor(bytes: Buffer) {
    this.#bytes = bytes;
    if (!bytes.subarray(0, HEADER_AREA_BYTES).includes('%PDF-')) {
      throw new UnreadableFile('is not a PDF file.');
    }
    const text = bytes.toString('latin1');
    if (/\/Encrypt(?=\s*(?:\d|<<))/.test(text)) {
      throw new UnreadableFile(
        'is protected, so its text cannot be read. Use a copy without protection.',
      );
    }
    this.#findObjects(text);
  }

  listPages(): PdfEntries[] {
    const catalog = this.#findCatalog();
    const pages: PdfEntries[] = [];
    const seen = new Set<PdfEntries>();
    const visit = (node: PdfEntries | null, inherited: PdfEntries) => {
      if (!node || seen.has(node) || pages.length >= MAX_PAGES) return;
      seen.add(node);
      const own = new Map([...inherited, ...node]);
      const kids = this.readList(node.get('Kids'));
      if (kids.length === 0) {
        if (this.readName(node.get('Type')) !== 'Pages') pages.push(own);
        return;
      }
      const passedOn = new Map([...own].filter(([key]) => INHERITED.includes(key)));
      for (const kid of kids) visit(this.readEntries(kid), passedOn);
    };
    visit(this.readEntries(catalog?.get('Pages')), new Map());
    return pages;
  }

  resolve(value: PdfValue | undefined): PdfValue {
    let resolved = value ?? null;
    for (let step = 0; isKind(resolved, 'ref'); step++) {
      if (step > MAX_REF_STEPS) return null;
      resolved = this.#readObject(resolved.id);
    }
    return resolved;
  }

  readEntries(value: PdfValue | undefined): PdfEntries | null {
    const resolved = this.resolve(value);
    if (isKind(resolved, 'stream')) return resolved.entries;
    return resolved instanceof Map ? resolved : null;
  }

  readStream(value: PdfValue | undefined): PdfStream | null {
    const resolved = this.resolve(value);
    return isKind(resolved, 'stream') ? resolved : null;
  }

  readList(value: PdfValue | undefined): PdfValue[] {
    const resolved = this.resolve(value);
    return Array.isArray(resolved) ? resolved : [];
  }

  readNumbers(value: PdfValue | undefined): number[] {
    return this.readList(value).map((item) => this.readNumber(item) ?? 0);
  }

  readName(value: PdfValue | undefined): string | null {
    const resolved = this.resolve(value);
    return isKind(resolved, 'name') ? resolved.text : null;
  }

  readNumber(value: PdfValue | undefined): number | null {
    const resolved = this.resolve(value);
    return typeof resolved === 'number' ? resolved : null;
  }

  decodeStream({ entries, bytes }: PdfStream): Buffer | null {
    const filters = this.#listNames(entries.get('Filter') ?? entries.get('F'));
    const allSettings = this.resolve(entries.get('DecodeParms') ?? entries.get('DP'));
    let decoded: Buffer | null = bytes;
    for (const [index, filter] of filters.entries()) {
      const settings = Array.isArray(allSettings) ? allSettings[index] : allSettings;
      decoded = decoded && decodeBytes(decoded, filter, this.#readFilterSettings(settings));
    }
    return decoded;
  }

  #listNames(value: PdfValue | undefined): string[] {
    const resolved = this.resolve(value);
    const names = Array.isArray(resolved) ? resolved : [resolved];
    return names.flatMap((name) => this.readName(name) ?? []);
  }

  #readFilterSettings(value: PdfValue | undefined): FilterSettings {
    const entries = this.readEntries(value);
    const read = (key: string, usual: number) => this.readNumber(entries?.get(key)) ?? usual;
    return {
      predictor: read('Predictor', 1),
      columns: read('Columns', 1),
      colors: read('Colors', 1),
      bitsPerComponent: read('BitsPerComponent', 8),
      earlyChange: read('EarlyChange', 1),
    };
  }

  #findObjects(text: string): void {
    const packs: { id: number; order: number }[] = [];
    let lastId = 0;
    for (const match of text.matchAll(OBJECT_START)) {
      if (match[1] === undefined) {
        packs.push({ id: lastId, order: this.#places.get(lastId)?.order ?? 0 });
        continue;
      }
      lastId = Number(match[1]);
      const start = match.index + match[0].length;
      this.#places.set(lastId, { bytes: this.#bytes, start, order: start });
    }
    for (const { id, order } of packs) this.#unpackObjects(id, order);
  }

  #unpackObjects(packId: number, order: number): void {
    const pack = this.readStream({ kind: 'ref', id: packId });
    if (!pack || this.readName(pack.entries.get('Type')) !== 'ObjStm') return;
    const bytes = this.decodeStream(pack);
    const firstStart = this.readNumber(pack.entries.get('First'));
    if (!bytes || firstStart === null) return;
    const header = new PdfReader(bytes);
    const count = this.readNumber(pack.entries.get('N')) ?? 0;
    for (let index = 0; index < count; index++) {
      const id = header.readValue();
      const offset = header.readValue();
      if (typeof id !== 'number' || typeof offset !== 'number') return;
      const known = this.#places.get(id);
      if (known && known.order > order) continue;
      this.#places.set(id, { bytes, start: firstStart + offset, order });
      this.#values.delete(id);
    }
  }

  #findCatalog(): PdfEntries | null {
    const catalogs = [...this.#places.keys()]
      .map((id) => ({ entries: this.#readEntriesOnly(id), order: this.#places.get(id)?.order ?? 0 }))
      .filter(({ entries }) => entries && this.readName(entries.get('Type')) === 'Catalog')
      .toSorted((a, b) => a.order - b.order);
    return catalogs.at(-1)?.entries ?? null;
  }

  #readEntriesOnly(id: number): PdfEntries | null {
    const value = this.#readObject(id);
    return value instanceof Map ? value : null;
  }

  #readObject(id: number): PdfValue {
    const known = this.#values.get(id);
    if (known !== undefined) return known;
    const place = this.#places.get(id);
    if (!place) return null;
    this.#values.set(id, null);
    const value = this.#readObjectAt(place);
    this.#values.set(id, value);
    return value;
  }

  #readObjectAt({ bytes, start }: ObjectPlace): PdfValue {
    const reader = new PdfReader(bytes, start);
    const value = reader.readValueOrRef() ?? null;
    if (!(value instanceof Map)) return value;
    const next = bytes.toString('latin1', reader.position, reader.position + 40);
    const [mark] = STREAM_START.exec(next) ?? [];
    if (mark === undefined) return value;
    const dataStart = reader.position + mark.length;
    const dataEnd = this.#findStreamEnd(bytes, dataStart, value);
    return { kind: 'stream', entries: value, bytes: bytes.subarray(dataStart, dataEnd) };
  }

  #findStreamEnd(bytes: Buffer, start: number, entries: PdfEntries): number {
    const length = this.readNumber(entries.get('Length'));
    if (length !== null && length >= 0) {
      const end = start + length;
      if (STREAM_END.test(bytes.toString('latin1', end, end + 30))) return end;
    }
    const end = bytes.indexOf('endstream', start);
    return end === -1 ? bytes.length : end;
  }
}
