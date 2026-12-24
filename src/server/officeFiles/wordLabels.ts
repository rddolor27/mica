import { type OpenTag, readAttribute, type XmlPiece } from './xml.ts';

const MAX_STYLE_STEPS = 20;
const BODY_TEXT_LEVEL = 9;
const DEEPEST_LIST_LEVEL = 8;
const ROMAN_PARTS: [number, string][] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];
const LETTER_COUNT = 26;
const LONGEST_LETTER_LABEL = 10;

export type ParagraphLook = {
  styleId?: string;
  listId?: string;
  listLevel?: number;
  outlineLevel?: number;
};

type Style = ParagraphLook & { name: string; basedOn?: string };

type ListLevel = { start: number; format: string; pattern: string };

type List = { levels: ListLevel[]; counts: number[] };

type ListUse = { list: List; restarts: Map<number, number>; isUsed: boolean };

export function createLabeller(
  stylePieces: Iterable<XmlPiece>,
  listPieces: Iterable<XmlPiece>,
): (look: ParagraphLook) => string {
  const styles = readStyles(stylePieces);
  const lists = readLists(listPieces);

  return (ownLook) => {
    const { listId, listLevel = 0, outlineLevel, isTitle } = findFullLook(ownLook, styles);
    const label = labelListItem(lists.get(listId ?? ''), listLevel);
    if (isTitle) return '# ';
    if (outlineLevel !== undefined && outlineLevel < BODY_TEXT_LEVEL) {
      const number = label === '' || label === '-' ? '' : `${label} `;
      return `${'#'.repeat(Math.min(outlineLevel + 1, 6))} ${number}`;
    }
    return label === '' ? '' : `${'  '.repeat(listLevel)}${label} `;
  };
}

export function readParagraphLook(tag: OpenTag, look: ParagraphLook): void {
  const value = readAttribute(tag, 'val') ?? '';
  switch (tag.name) {
    case 'pStyle':
      look.styleId = value;
      break;
    case 'numId':
      look.listId = value;
      break;
    case 'ilvl':
      look.listLevel = readLevel(value, DEEPEST_LIST_LEVEL);
      break;
    case 'outlineLvl':
      look.outlineLevel = readLevel(value, BODY_TEXT_LEVEL);
      break;
  }
}

function readLevel(value: string | null, deepest: number): number {
  return Math.min(Math.max(0, Math.trunc(Number(value)) || 0), deepest);
}

function findFullLook(
  ownLook: ParagraphLook,
  styles: Map<string, Style>,
): ParagraphLook & { isTitle: boolean } {
  const full = { ...ownLook, isTitle: false };
  let styleId = ownLook.styleId;
  for (let step = 0; step < MAX_STYLE_STEPS && styleId; step++) {
    const style = styles.get(styleId);
    if (!style) break;
    if (full.listId === undefined && style.listId !== undefined) {
      full.listId = style.listId;
      full.listLevel = style.listLevel;
    }
    full.outlineLevel ??= style.outlineLevel;
    full.isTitle ||= style.name.toLowerCase() === 'title';
    styleId = style.basedOn;
  }
  return full;
}

function readStyles(pieces: Iterable<XmlPiece>): Map<string, Style> {
  const styles = new Map<string, Style>();
  let style: Style = { name: '' };
  for (const piece of pieces) {
    if (piece.kind !== 'open') continue;
    if (piece.name === 'style') {
      style = { name: '' };
      styles.set(readAttribute(piece, 'styleId') ?? '', style);
    } else if (piece.name === 'name') style.name = readAttribute(piece, 'val') ?? '';
    else if (piece.name === 'basedOn') style.basedOn = readAttribute(piece, 'val') ?? '';
    else readParagraphLook(piece, style);
  }
  return styles;
}

function readLists(pieces: Iterable<XmlPiece>): Map<string, ListUse> {
  const listsByKind = new Map<string, List>();
  const uses = new Map<string, ListUse>();
  let list: List = { levels: [], counts: [] };
  let use: ListUse | null = null;
  let useId = '';
  let levelIndex = 0;
  for (const piece of pieces) {
    if (piece.kind !== 'open') continue;
    const value = readAttribute(piece, 'val') ?? '';
    switch (piece.name) {
      case 'abstractNum':
        list = { levels: [], counts: [] };
        listsByKind.set(readAttribute(piece, 'abstractNumId') ?? '', list);
        break;
      case 'num':
        useId = readAttribute(piece, 'numId') ?? '';
        use = null;
        break;
      case 'abstractNumId':
        use = { list: listsByKind.get(value) ?? list, restarts: new Map(), isUsed: false };
        uses.set(useId, use);
        break;
      case 'lvl':
      case 'lvlOverride':
        levelIndex = readLevel(readAttribute(piece, 'ilvl'), DEEPEST_LIST_LEVEL);
        if (!use) list.levels[levelIndex] = { start: 1, format: 'decimal', pattern: '' };
        break;
      case 'startOverride':
        use?.restarts.set(levelIndex, Number(value) || 0);
        break;
      default:
        if (!use) readListLevel(piece.name, value, list.levels[levelIndex]);
    }
  }
  return uses;
}

function readListLevel(name: string, value: string, level: ListLevel | undefined): void {
  if (!level) return;
  if (name === 'start') level.start = Number(value) || 0;
  if (name === 'numFmt') level.format = value;
  if (name === 'lvlText') level.pattern = value;
}

function labelListItem(use: ListUse | undefined, levelIndex: number): string {
  if (!use) return '';
  const { list, restarts } = use;
  const level = list.levels[levelIndex];
  if (!level || level.format === 'bullet') return '-';
  if (!use.isUsed) {
    use.isUsed = true;
    for (const [restartedIndex, start] of restarts) list.counts[restartedIndex] = start - 1;
  }
  list.counts[levelIndex] = (list.counts[levelIndex] ?? level.start - 1) + 1;
  list.counts.length = levelIndex + 1;
  return level.pattern.replace(/%(\d)/g, (_, digit: string) => {
    const index = Number(digit) - 1;
    const shownLevel = list.levels[index];
    return formatCount(list.counts[index] ?? shownLevel?.start ?? 1, shownLevel?.format ?? '');
  });
}

function formatCount(count: number, format: string): string {
  switch (format) {
    case 'none':
      return '';
    case 'decimalZero':
      return String(count).padStart(2, '0');
    case 'lowerLetter':
      return writeLetters(count);
    case 'upperLetter':
      return writeLetters(count).toUpperCase();
    case 'lowerRoman':
      return writeRoman(count);
    case 'upperRoman':
      return writeRoman(count).toUpperCase();
    default:
      return String(count);
  }
}

function writeLetters(count: number): string {
  const letter = String.fromCharCode(97 + ((count - 1) % LETTER_COUNT));
  const repeats = Math.ceil(count / LETTER_COUNT);
  return count < 1 || repeats > LONGEST_LETTER_LABEL ? String(count) : letter.repeat(repeats);
}

function writeRoman(count: number): string {
  if (count < 1 || count > 3999) return String(count);
  let rest = count;
  let text = '';
  for (const [value, letters] of ROMAN_PARTS) {
    while (rest >= value) {
      text += letters;
      rest -= value;
    }
  }
  return text;
}
