import { readUtf16 } from './characterMap.ts';
import type { PdfFile } from './pdfFile.ts';
import { openFont, type PdfFont } from './pdfFont.ts';
import { isKind, type PdfEntries, PdfReader, type PdfStream, type PdfValue } from './pdfReader.ts';

const MAX_NESTED_FORMS = 12;
const MAX_OPERATORS_PER_PAGE = 5_000_000;
const WIDEST_KERNING = 0.15;
const IS_HIDDEN = 2;
const END_OF_PICTURE = /\sEI(?=[\s/])/g;
const UTF16_MARK = 0xfeff;

type Matrix = readonly [number, number, number, number, number, number];

export type TextPiece = {
  text: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  size: number;
  angle: number;
};

export type PageContent = { pieces: TextPiece[]; hasPictures: boolean };

type GivenText = { text: string; isUsed: boolean };

type PaintState = {
  matrix: Matrix;
  font: PdfFont | null;
  size: number;
  letterSpace: number;
  wordSpace: number;
  stretch: number;
  leading: number;
  rise: number;
};

const NO_CHANGE: Matrix = [1, 0, 0, 1, 0, 0];
const FIRST_STATE: PaintState = {
  matrix: NO_CHANGE,
  font: null,
  size: 1,
  letterSpace: 0,
  wordSpace: 0,
  stretch: 1,
  leading: 0,
  rise: 0,
};

export class PageReader {
  readonly #file: PdfFile;
  readonly #fonts = new Map<PdfEntries, PdfFont>();

  constructor(file: PdfFile) {
    this.#file = file;
  }

  readPage(page: PdfEntries): PageContent {
    const painter = new Painter(this.#file, (entries) => this.#findFont(entries));
    const resources = this.#file.readEntries(page.get('Resources'));
    painter.paint(this.#readContents(page.get('Contents')), resources, FIRST_STATE, 0);
    for (const note of this.#file.readList(page.get('Annots'))) {
      const entries = this.#file.readEntries(note);
      if (entries) this.#paintNote(painter, entries);
    }
    return painter.content;
  }

  #findFont(entries: PdfEntries): PdfFont {
    const font = this.#fonts.get(entries) ?? openFont(this.#file, entries);
    this.#fonts.set(entries, font);
    return font;
  }

  #readContents(value: PdfValue | undefined): Buffer {
    const contents = this.#file.resolve(value);
    const parts = (Array.isArray(contents) ? contents : [contents]).flatMap((part) => {
      const stream = this.#file.readStream(part);
      return (stream && this.#file.decodeStream(stream)) ?? [];
    });
    return Buffer.concat(parts.flatMap((part) => [part, Buffer.from('\n')]));
  }

  #paintNote(painter: Painter, note: PdfEntries): void {
    const file = this.#file;
    if (((file.readNumber(note.get('F')) ?? 0) & IS_HIDDEN) !== 0) return;
    const looks = file.readEntries(note.get('AP'))?.get('N');
    const stateName = file.readName(note.get('AS')) ?? '';
    const look = file.readStream(looks) ?? file.readStream(file.readEntries(looks)?.get(stateName));
    const [left = 0, bottom = 0, right = 0, top = 0] = file.readNumbers(note.get('Rect'));
    if (!look) return;
    const box = file.readNumbers(look.entries.get('BBox'));
    const [boxLeft = 0, boxBottom = 0, boxRight = 0, boxTop = 0] = moveBox(
      box,
      readMatrix(file, look.entries.get('Matrix')),
    );
    const scaleX = (right - left) / (boxRight - boxLeft || 1);
    const scaleY = (top - bottom) / (boxTop - boxBottom || 1);
    const matrix: Matrix = [
      scaleX,
      0,
      0,
      scaleY,
      Math.min(left, right) - boxLeft * scaleX,
      Math.min(bottom, top) - boxBottom * scaleY,
    ];
    painter.paintForm(look, null, { ...FIRST_STATE, matrix }, 0);
  }
}

class Painter {
  readonly content: PageContent = { pieces: [], hasPictures: false };
  readonly #file: PdfFile;
  readonly #findFont: (entries: PdfEntries) => PdfFont;
  readonly #givenTexts: (GivenText | null)[] = [];
  #operatorCount = 0;

  constructor(file: PdfFile, findFont: (entries: PdfEntries) => PdfFont) {
    this.#file = file;
    this.#findFont = findFont;
  }

  paint(
    bytes: Buffer,
    resources: PdfEntries | null,
    firstState: PaintState,
    depth: number,
  ): void {
    const reader = new PdfReader(bytes);
    const savedStates: PaintState[] = [];
    let state = { ...firstState };
    let textMatrix = NO_CHANGE;
    let lineMatrix = NO_CHANGE;
    let operands: PdfValue[] = [];

    const readNumber = (index: number) => {
      const operand = operands[index];
      return typeof operand === 'number' ? operand : 0;
    };
    const goToLine = (x: number, y: number) => {
      lineMatrix = multiply([1, 0, 0, 1, x, y], lineMatrix);
      textMatrix = lineMatrix;
    };
    const showTexts = (items: PdfValue[]) => {
      textMatrix = this.#showTexts(items, state, textMatrix);
    };

    while (this.#operatorCount < MAX_OPERATORS_PER_PAGE) {
      const value = reader.readValue();
      if (value === undefined) return;
      if (!isKind(value, 'word')) {
        operands.push(value);
        continue;
      }
      this.#operatorCount += 1;
      switch (value.text) {
        case 'q':
          savedStates.push({ ...state });
          break;
        case 'Q':
          state = savedStates.pop() ?? state;
          break;
        case 'cm':
          state.matrix = multiply(toMatrix(operands), state.matrix);
          break;
        case 'BT':
          textMatrix = NO_CHANGE;
          lineMatrix = NO_CHANGE;
          break;
        case 'Tf':
          state.font = this.#readFont(resources, operands[0]);
          state.size = readNumber(1);
          break;
        case 'gs':
          this.#useSettings(resources, operands[0], state);
          break;
        case 'Tc':
          state.letterSpace = readNumber(0);
          break;
        case 'Tw':
          state.wordSpace = readNumber(0);
          break;
        case 'Tz':
          state.stretch = readNumber(0) / 100;
          break;
        case 'TL':
          state.leading = readNumber(0);
          break;
        case 'Ts':
          state.rise = readNumber(0);
          break;
        case 'TD':
          state.leading = -readNumber(1);
          goToLine(readNumber(0), readNumber(1));
          break;
        case 'Td':
          goToLine(readNumber(0), readNumber(1));
          break;
        case 'Tm':
          lineMatrix = toMatrix(operands);
          textMatrix = lineMatrix;
          break;
        case 'T*':
          goToLine(0, -state.leading);
          break;
        case 'Tj':
          showTexts(operands);
          break;
        case 'TJ':
          showTexts(Array.isArray(operands[0]) ? operands[0] : []);
          break;
        case "'":
          goToLine(0, -state.leading);
          showTexts(operands);
          break;
        case '"':
          state.wordSpace = readNumber(0);
          state.letterSpace = readNumber(1);
          goToLine(0, -state.leading);
          showTexts(operands.slice(2));
          break;
        case 'BMC':
          this.#givenTexts.push(null);
          break;
        case 'BDC':
          this.#givenTexts.push(this.#readGivenText(resources, operands[1]));
          break;
        case 'EMC':
          this.#givenTexts.pop();
          break;
        case 'Do':
          this.#paintObject(resources, operands[0], state, depth);
          break;
        case 'ID':
          this.content.hasPictures = true;
          reader.position = findEndOfPicture(bytes, reader.position);
      }
      operands = [];
    }
  }

  paintForm(
    form: PdfStream,
    outerResources: PdfEntries | null,
    state: PaintState,
    depth: number,
  ): void {
    const bytes = this.#file.decodeStream(form);
    if (!bytes || depth > MAX_NESTED_FORMS) return;
    const matrix = multiply(readMatrix(this.#file, form.entries.get('Matrix')), state.matrix);
    const resources = this.#file.readEntries(form.entries.get('Resources')) ?? outerResources;
    this.paint(bytes, resources, { ...state, matrix }, depth + 1);
  }

  #paintObject(
    resources: PdfEntries | null,
    name: PdfValue | undefined,
    state: PaintState,
    depth: number,
  ): void {
    const object = this.#file.readStream(this.#findResource(resources, 'XObject', name));
    if (!object) return;
    const kind = this.#file.readName(object.entries.get('Subtype'));
    if (kind === 'Image') this.content.hasPictures = true;
    if (kind === 'Form') this.paintForm(object, resources, state, depth);
  }

  #readGivenText(
    resources: PdfEntries | null,
    value: PdfValue | undefined,
  ): GivenText | null {
    const entries = this.#file.readEntries(
      this.#findResource(resources, 'Properties', value) ?? value,
    );
    const bytes = this.#file.resolve(entries?.get('ActualText'));
    if (!Buffer.isBuffer(bytes)) return null;
    const isUtf16 = bytes.length >= 2 && bytes.readUInt16BE(0) === UTF16_MARK;
    const text = isUtf16 ? readUtf16(bytes.subarray(2)) : bytes.toString('latin1');
    return { text: text.replace('\u00ad', '-'), isUsed: false };
  }

  #useSettings(
    resources: PdfEntries | null,
    name: PdfValue | undefined,
    state: PaintState,
  ): void {
    const settings = this.#file.readEntries(this.#findResource(resources, 'ExtGState', name));
    const [font, size] = this.#file.readList(settings?.get('Font'));
    const entries = this.#file.readEntries(font);
    if (!entries) return;
    state.font = this.#findFont(entries);
    state.size = this.#file.readNumber(size) ?? state.size;
  }

  #readFont(resources: PdfEntries | null, name: PdfValue | undefined): PdfFont | null {
    const entries = this.#file.readEntries(this.#findResource(resources, 'Font', name));
    return entries && this.#findFont(entries);
  }

  #findResource(
    resources: PdfEntries | null,
    kind: string,
    name: PdfValue | undefined,
  ): PdfValue | undefined {
    return isKind(name, 'name')
      ? this.#file.readEntries(resources?.get(kind))?.get(name.text)
      : undefined;
  }

  #showTexts(items: PdfValue[], state: PaintState, firstMatrix: Matrix): Matrix {
    const { font, size, letterSpace, wordSpace, stretch, rise } = state;
    if (!font) return firstMatrix;
    const given = this.#givenTexts.findLast((text) => text !== null);
    let matrix = firstMatrix;
    let piece: TextPiece | null = null;
    for (const item of items) {
      if (typeof item === 'number') {
        const shift = (-item / 1000) * size * stretch;
        matrix = multiply([1, 0, 0, 1, shift, 0], matrix);
        if (Math.abs(item / 1000) > WIDEST_KERNING) piece = null;
        continue;
      }
      if (!Buffer.isBuffer(item)) continue;
      for (const { text, width, isWordSpace } of font.readGlyphs(item)) {
        const shift = (width * size + letterSpace + (isWordSpace ? wordSpace : 0)) * stretch;
        const place = multiply(matrix, state.matrix);
        matrix = multiply([1, 0, 0, 1, shift, 0], matrix);
        if (!piece) {
          piece = startPiece(place, size, rise);
          this.content.pieces.push(piece);
        }
        piece.text += given ? takeGivenText(given) : text;
        [piece.endX, piece.endY] = movePoint([shift, rise], place);
      }
    }
    return matrix;
  }
}

function takeGivenText(given: GivenText): string {
  const text = given.isUsed ? '' : given.text;
  given.isUsed = true;
  return text;
}

function startPiece(place: Matrix, size: number, rise: number): TextPiece {
  const [a, b, c, d] = place;
  const [startX, startY] = movePoint([0, rise], place);
  return {
    text: '',
    startX,
    startY,
    endX: startX,
    endY: startY,
    size: Math.abs(size) * Math.hypot(c, d),
    angle: Math.atan2(b * Math.sign(size || 1), a * Math.sign(size || 1)),
  };
}

function findEndOfPicture(bytes: Buffer, start: number): number {
  const text = bytes.toString('latin1', start);
  for (const { index } of text.matchAll(END_OF_PICTURE)) {
    if (/^[\s\x20-\x7e]*$/.test(text.slice(index, index + 20))) return start + index + 3;
  }
  return bytes.length;
}

function moveBox(box: number[], matrix: Matrix): number[] {
  const [left = 0, bottom = 0, right = 0, top = 0] = box;
  const corners = [
    [left, bottom],
    [left, top],
    [right, bottom],
    [right, top],
  ].map(([x = 0, y = 0]) => movePoint([x, y], matrix));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function readMatrix(file: PdfFile, value: PdfValue | undefined): Matrix {
  const numbers = file.readNumbers(value);
  return numbers.length === 6 ? toMatrix(numbers) : NO_CHANGE;
}

function toMatrix(values: PdfValue[]): Matrix {
  const [a, b, c, d, e, f] = values.map((value) => (typeof value === 'number' ? value : 0));
  return [a ?? 1, b ?? 0, c ?? 0, d ?? 1, e ?? 0, f ?? 0];
}

function multiply(first: Matrix, second: Matrix): Matrix {
  const [a, b, c, d, e, f] = first;
  const [g, h, i, j, k, l] = second;
  return [
    a * g + b * i,
    a * h + b * j,
    c * g + d * i,
    c * h + d * j,
    e * g + f * i + k,
    e * h + f * j + l,
  ];
}

function movePoint([x, y]: [number, number], [a, b, c, d, e, f]: Matrix): [number, number] {
  return [a * x + c * y + e, b * x + d * y + f];
}
