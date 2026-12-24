import { readAttribute, type XmlPiece } from './xml.ts';

const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;
const DAY_ZERO_MS = Date.UTC(1899, 11, 30);
const DAYS_TO_1904 = 1462;
const MISSING_LEAP_DAY = 60;
const LAST_DAY = 2_958_465;
const MIDNIGHT = '00:00:00';
const SHOWN_DIGITS = 15;
const LONGEST_FORMAT = 255;

const NOT_A_PART = /"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]|_.|\*./gi;

const UNIT = /\[\$([^\]-]+)[^\]]*\]|"([^"]+)"/;
const SHOWS_THE_NUMBER = /[0#?]|general/i;
const SHOWS_THOUSANDS_OR_MILLIONS = /[0#?],+(?![,0#?])/;

type NumberKind = 'number' | 'date' | 'dateAndTime' | 'time' | 'duration' | 'percent';

type NumberLook = { kind: NumberKind; unit: string };

const PLAIN: NumberLook = { kind: 'number', unit: '' };

const KNOWN_KINDS: [first: number, last: number, kind: NumberKind][] = [
  [9, 10, 'percent'],
  [14, 17, 'date'],
  [18, 21, 'time'],
  [22, 22, 'dateAndTime'],
  [27, 31, 'date'],
  [32, 35, 'time'],
  [36, 36, 'date'],
  [45, 45, 'time'],
  [46, 46, 'duration'],
  [47, 47, 'time'],
  [50, 58, 'date'],
];

export function createValueWriter(
  stylePieces: Iterable<XmlPiece>,
  startsIn1904: boolean,
): (text: string, styleIndex: number) => string {
  const looks = readNumberLooks(stylePieces);
  return (text, styleIndex) => {
    const value = Number(text);
    if (!Number.isFinite(value)) return text;
    const days = startsIn1904 ? value + DAYS_TO_1904 : value;
    const { kind, unit } = looks[styleIndex] ?? PLAIN;
    if (kind === 'percent') return `${writeNumber(value * 100)}%`;
    if (kind === 'number') return `${writeNumber(value)} ${unit}`.trim();
    if (days < 0 || days > LAST_DAY) return writeNumber(value);
    if (kind === 'duration') return writeDuration(value);
    const { date, time } = readDay(days);
    if (kind === 'time' && value < 1) return time;
    return kind === 'date' && time === MIDNIGHT ? date : `${date} ${time}`;
  };
}

function readNumberLooks(pieces: Iterable<XmlPiece>): NumberLook[] {
  const ownLooks = new Map<number, NumberLook>();
  const looks: NumberLook[] = [];
  let isCellStyle = false;
  for (const piece of pieces) {
    if (piece.kind === 'text') continue;
    if (piece.name === 'cellXfs') isCellStyle = piece.kind === 'open';
    if (piece.kind !== 'open') continue;
    if (piece.name === 'numFmt') {
      const id = Number(readAttribute(piece, 'numFmtId'));
      ownLooks.set(id, findLook(readAttribute(piece, 'formatCode') ?? ''));
    }
    if (piece.name === 'xf' && isCellStyle) {
      const id = Number(readAttribute(piece, 'numFmtId'));
      const known = KNOWN_KINDS.find(([first, last]) => id >= first && id <= last);
      looks.push(ownLooks.get(id) ?? (known ? { kind: known[2], unit: '' } : PLAIN));
    }
  }
  return looks;
}

function findLook(format: string): NumberLook {
  if (format.length > LONGEST_FORMAT) return PLAIN;
  return { kind: findKind(format), unit: findUnit(format) };
}

function findUnit(format: string): string {
  const [firstSection = ''] = format.split(';');
  const digits = firstSection.replace(NOT_A_PART, '');
  if (!SHOWS_THE_NUMBER.test(digits) || SHOWS_THOUSANDS_OR_MILLIONS.test(digits)) return '';
  const [, currency, words] = UNIT.exec(firstSection) ?? [];
  return (currency ?? words ?? '').trim();
}

function findKind(format: string): NumberKind {
  const [firstSection = ''] = format.replace(NOT_A_PART, '').toLowerCase().split(';');
  if (/\[[hms]+\]/.test(firstSection)) return 'duration';
  if (firstSection.includes('general')) return 'number';
  const hasTime = /[hs]/.test(firstSection);
  const hasDate = /[yd]/.test(firstSection) || (firstSection.includes('m') && !hasTime);
  if (hasDate) return hasTime ? 'dateAndTime' : 'date';
  if (hasTime) return 'time';
  return firstSection.includes('%') ? 'percent' : 'number';
}

function readDay(days: number): { date: string; time: string } {
  const realDays = days < MISSING_LEAP_DAY ? days + 1 : days;
  const wholeSecondsMs = Math.round((realDays * MS_PER_DAY) / 1000) * 1000;
  const [date = '', time = ''] = new Date(DAY_ZERO_MS + wholeSecondsMs).toISOString().split('T');
  return { date, time: time.slice(0, 8) };
}

function writeDuration(days: number): string {
  const minutes = Math.round(days * MINUTES_PER_DAY);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} hours`;
}

function writeNumber(value: number): string {
  return String(Number(value.toPrecision(SHOWN_DIGITS)));
}
