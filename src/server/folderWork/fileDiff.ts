import type { DiffLine } from '../../shared/events.ts';

const LINES_AROUND_A_CHANGE = 3;
const MAX_COMPARED_PAIRS = 4_000_000;

export function compareTexts(before: string, after: string): DiffLine[] {
  return hideFarLines(matchLines(before.split('\n'), after.split('\n')));
}

export function showNewText(text: string): DiffLine[] {
  return markLines('added', text.replace(/\n$/, '').split('\n'));
}

export function rebuildLinesBefore(linesAfter: string[], changedLines: DiffLine[]): string[] {
  let nextLine = 0;
  return changedLines.flatMap(({ mark, text }) => {
    if (mark === 'removed') return text;
    const firstLine = nextLine;
    nextLine += mark === 'gap' ? Number(text) : 1;
    return mark === 'added' ? [] : linesAfter.slice(firstLine, nextLine);
  });
}

function markLines(mark: DiffLine['mark'], lines: string[]): DiffLine[] {
  return lines.map((text) => ({ mark, text }));
}

function matchLines(before: string[], after: string[]): DiffLine[] {
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < shortest - start && before.at(-1 - end) === after.at(-1 - end)) end += 1;
  return [
    ...markLines('same', before.slice(0, start)),
    ...matchMiddle(before.slice(start, before.length - end), after.slice(start, after.length - end)),
    ...markLines('same', before.slice(before.length - end)),
  ];
}

function matchMiddle(before: string[], after: string[]): DiffLine[] {
  if (before.length * after.length > MAX_COMPARED_PAIRS) {
    return [...markLines('removed', before), ...markLines('added', after)];
  }
  const countMatches = createMatchCounter(before, after);
  const lines: DiffLine[] = [];
  let row = 0;
  let column = 0;
  while (row < before.length || column < after.length) {
    const removed = before[row];
    const added = after[column];
    if (removed !== undefined && removed === added) {
      lines.push({ mark: 'same', text: removed });
      row += 1;
      column += 1;
    } else if (
      removed !== undefined &&
      (added === undefined || countMatches(row + 1, column) >= countMatches(row, column + 1))
    ) {
      lines.push({ mark: 'removed', text: removed });
      row += 1;
    } else if (added !== undefined) {
      lines.push({ mark: 'added', text: added });
      column += 1;
    }
  }
  return lines;
}

function createMatchCounter(
  before: string[],
  after: string[],
): (row: number, column: number) => number {
  const width = after.length + 1;
  const counts = new Uint32Array((before.length + 1) * width);
  const countMatches = (row: number, column: number) => counts[row * width + column] ?? 0;
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      counts[row * width + column] =
        before[row] === after[column]
          ? countMatches(row + 1, column + 1) + 1
          : Math.max(countMatches(row + 1, column), countMatches(row, column + 1));
    }
  }
  return countMatches;
}

function hideFarLines(lines: DiffLine[]): DiffLine[] {
  const isNear = new Uint8Array(lines.length);
  for (const [index, { mark }] of lines.entries()) {
    if (mark === 'same') continue;
    isNear.fill(1, Math.max(0, index - LINES_AROUND_A_CHANGE), index + LINES_AROUND_A_CHANGE + 1);
  }
  const shown: DiffLine[] = [];
  let hiddenCount = 0;
  const closeGap = () => {
    if (hiddenCount > 0) shown.push({ mark: 'gap', text: String(hiddenCount) });
    hiddenCount = 0;
  };
  for (const [index, line] of lines.entries()) {
    if (isNear[index]) {
      closeGap();
      shown.push(line);
    } else {
      hiddenCount += 1;
    }
  }
  closeGap();
  return shown;
}
