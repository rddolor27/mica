import { type Archive, findMainPart, findPartOfType } from './archive.ts';
import { createValueWriter } from './excelValues.ts';
import { writeTextTable } from './textTable.ts';
import { failAsDamaged } from './unreadableFile.ts';
import { createLengthLimit } from './writtenLength.ts';
import { readAttribute, type XmlPiece } from './xml.ts';

const MAX_CELLS = 100_000;
const MAX_ROWS = 20_000;
const MAX_COLUMNS = 100;
const LETTER_COUNT = 26;
const NO_SAVED_RESULT = '(a formula without a saved result)';

type Sheet = { name: string; relationId: string; isHidden: boolean };

type Cell = { type: string; styleIndex: number; value: string; formula: string | null };

type SheetRow = { number: number; cells: Map<number, string> };

type SheetContent = { rows: SheetRow[]; isCut: boolean; hasDrawing: boolean };

type WriteValue = (text: string, styleIndex: number) => string;

export function readExcelText(archive: Archive): string {
  const mainPart = findMainPart(archive);
  const relations = archive.readRelations(mainPart);
  const readRelated = (type: string) => {
    const name = findPartOfType(relations, type);
    return (name && archive.readPart(name)) || [];
  };
  const sharedTexts = readSharedTexts(readRelated('sharedStrings'));
  const { sheets, startsIn1904 } = readWorkbook(archive.readPart(mainPart) ?? failAsDamaged());
  const writeValue = createValueWriter(readRelated('styles'), startsIn1904);
  const checkLength = createLengthLimit();
  let freeCells = MAX_CELLS;
  return sheets
    .map(({ name, relationId, isHidden }) => {
      const partName = relations.get(relationId)?.target;
      const pieces = partName ? archive.readPart(partName) : null;
      if (!pieces) return `# Sheet: ${name}\n\n(This sheet has no cells.)`;
      const content = readSheet(pieces, sharedTexts, writeValue, checkLength, freeCells);
      for (const { cells } of content.rows) freeCells -= cells.size;
      return describeSheet(name, isHidden, content);
    })
    .join('\n\n');
}

function readWorkbook(pieces: Iterable<XmlPiece>): { sheets: Sheet[]; startsIn1904: boolean } {
  const sheets: Sheet[] = [];
  let startsIn1904 = false;
  for (const piece of pieces) {
    if (piece.kind !== 'open') continue;
    if (piece.name === 'workbookPr') {
      startsIn1904 = ['1', 'true'].includes(readAttribute(piece, 'date1904') ?? '');
    }
    if (piece.name === 'sheet') {
      sheets.push({
        name: readAttribute(piece, 'name') ?? '',
        relationId: readAttribute(piece, 'id') ?? '',
        isHidden: (readAttribute(piece, 'state') ?? 'visible') !== 'visible',
      });
    }
  }
  return { sheets, startsIn1904 };
}

function readSharedTexts(pieces: Iterable<XmlPiece>): string[] {
  const texts: string[] = [];
  let isText = false;
  let isReadingHelp = false;
  let text = '';
  for (const piece of pieces) {
    if (piece.kind === 'text') {
      if (isText && !isReadingHelp) text += piece.text;
      continue;
    }
    const isOpen = piece.kind === 'open';
    if (piece.name === 't') isText = isOpen;
    if (piece.name === 'rPh') isReadingHelp = isOpen;
    if (piece.name === 'si' && isOpen) text = '';
    if (piece.name === 'si' && !isOpen) texts.push(text);
  }
  return texts;
}

function readSheet(
  pieces: Iterable<XmlPiece>,
  sharedTexts: string[],
  writeValue: WriteValue,
  checkLength: (writtenText: string) => void,
  mostCells: number,
): SheetContent {
  const content: SheetContent = { rows: [], isCut: false, hasDrawing: false };
  let row: SheetRow = { number: 0, cells: new Map() };
  let cell: Cell = { type: 'n', styleIndex: 0, value: '', formula: null };
  let column = 0;
  let cellCount = 0;
  let place: 'value' | 'formula' | null = null;

  for (const piece of pieces) {
    if (piece.kind === 'text') {
      if (place === 'value') cell.value += piece.text;
      if (place === 'formula') cell.formula += piece.text;
      continue;
    }
    if (piece.kind === 'close') {
      if (piece.name === 'c') keepCell();
      if (['v', 't', 'f'].includes(piece.name)) place = null;
      const isFull = cellCount >= mostCells || content.rows.length >= MAX_ROWS;
      if (isFull) return { ...content, isCut: true };
      continue;
    }
    switch (piece.name) {
      case 'row':
        row = { number: Number(readAttribute(piece, 'r')) || row.number + 1, cells: new Map() };
        column = 0;
        break;
      case 'c':
        column = readColumn(readAttribute(piece, 'r')) ?? column + 1;
        cell = {
          type: readAttribute(piece, 't') ?? 'n',
          styleIndex: Number(readAttribute(piece, 's')) || 0,
          value: '',
          formula: null,
        };
        break;
      case 'v':
      case 't':
        place = 'value';
        break;
      case 'f':
        place = 'formula';
        cell.formula = '';
        break;
      case 'drawing':
        content.hasDrawing = true;
        break;
    }
  }
  return content;

  function keepCell(): void {
    const text = writeCellText(cell, sharedTexts, writeValue);
    if (text === '') return;
    if (column > MAX_COLUMNS) {
      content.isCut = true;
      return;
    }
    checkLength(text);
    if (row.cells.size === 0) content.rows.push(row);
    row.cells.set(column, text);
    cellCount += 1;
  }
}

function writeCellText(
  { type, styleIndex, value, formula }: Cell,
  sharedTexts: string[],
  writeValue: WriteValue,
): string {
  if (value === '' && formula !== null) return formula === '' ? NO_SAVED_RESULT : `=${formula}`;
  switch (type) {
    case 's':
      return sharedTexts[Number(value)] ?? '';
    case 'b':
      return value === '1' ? 'TRUE' : 'FALSE';
    case 'n':
      return value === '' ? '' : writeValue(value, styleIndex);
    default:
      return value;
  }
}

function describeSheet(
  name: string,
  isHidden: boolean,
  { rows, isCut, hasDrawing }: SheetContent,
): string {
  const columns = [...new Set(rows.flatMap(({ cells }) => [...cells.keys()]))].sort((a, b) => a - b);
  const table = writeTextTable([
    ['', ...columns.map(nameColumn)],
    ...rows.map(({ number, cells }) => [
      String(number),
      ...columns.map((column) => cells.get(column) ?? ''),
    ]),
  ]);
  return [
    `# Sheet: ${name}${isHidden ? ' (hidden in Excel)' : ''}`,
    rows.length === 0 ? '(This sheet has no cells with text or numbers.)' : table.join('\n'),
    isCut && '(This sheet is too big. The rest of it is not shown.)',
    hasDrawing && '(The pictures and charts of this sheet are not shown.)',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function readColumn(address: string | null): number | null {
  const letters = /^[A-Z]{1,3}/.exec(address ?? '')?.[0];
  if (!letters) return null;
  return [...letters].reduce((total, letter) => total * LETTER_COUNT + letter.charCodeAt(0) - 64, 0);
}

function nameColumn(column: number): string {
  const rest = (column - 1) % LETTER_COUNT;
  const letter = String.fromCharCode(65 + rest);
  return column > LETTER_COUNT ? nameColumn((column - 1 - rest) / LETTER_COUNT) + letter : letter;
}
