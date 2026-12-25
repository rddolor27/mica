import type { TextPiece } from './pdfPage.ts';

const WIDEST_BASELINE_SHIFT = 0.4;
const WIDEST_OVERLAP = 0.5;
const LARGEST_SCRIPT = 0.85;
const WIDEST_SCRIPT_SHIFT = 0.6;
const LONGEST_SCRIPT = 12;
const SMALLEST_SCRIPT_SHIFT = 0.05;
const RAISED_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const LOWERED_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
const SAME_PLACE = 0.15;
const WORD_GAP = 0.15;
const COLUMN_GAP = 1;
const PARAGRAPH_GAP = 1.5;
const FEWEST_COLUMN_LINES = 12;
const SHORTEST_PROSE_LINE = 20;
const OPEN_ROWS = 6;

type Box = { left: number; right: number; baseline: number; size: number };
type Segment = Box & { text: string; order: number };

export function arrangeText(pieces: TextPiece[]): string {
  const groups = Map.groupBy(pieces, ({ angle }) => (toDegrees(angle) + 360) % 360);
  return [...groups]
    .toSorted(([, first], [, second]) => second.length - first.length)
    .map(([degrees, group]) => arrangeGroup(group.map((piece, order) => turn(piece, degrees, order))))
    .filter((text) => text !== '')
    .join('\n\n');
}

function toDegrees(angle: number): number {
  return Math.round((angle * 180) / Math.PI);
}

function turn(piece: TextPiece, degrees: number, order: number): Segment {
  const angle = (degrees * Math.PI) / 180;
  const along = (x: number, y: number) => x * Math.cos(angle) + y * Math.sin(angle);
  const start = along(piece.startX, piece.startY);
  const end = along(piece.endX, piece.endY);
  return {
    text: piece.text,
    left: Math.min(start, end),
    right: Math.max(start, end),
    baseline: piece.startY * Math.cos(angle) - piece.startX * Math.sin(angle),
    size: piece.size,
    order,
  };
}

function arrangeGroup(pieces: Segment[]): string {
  const placed = placeScriptsOnTheirLine(removeRepeated(pieces));
  const segments = groupIntoRows(placed).flatMap(joinIntoSegments);
  return splitIntoBlocks(segments)
    .map(writeBlock)
    .filter((text) => text !== '')
    .join('\n\n');
}

function removeRepeated(pieces: Segment[]): Segment[] {
  const kept = new Map<string, Segment[]>();
  return pieces.filter((piece) => {
    const twins = kept.get(piece.text) ?? [];
    kept.set(piece.text, twins);
    const isRepeated = twins.some(
      (twin) =>
        Math.abs(twin.left - piece.left) < SAME_PLACE * piece.size &&
        Math.abs(twin.baseline - piece.baseline) < SAME_PLACE * piece.size,
    );
    if (!isRepeated) twins.push(piece);
    return !isRepeated;
  });
}

function placeScriptsOnTheirLine(pieces: Segment[]): Segment[] {
  let line: Segment | null = null;
  return pieces.map((piece, index) => {
    if (line && isScriptOf(piece, line)) {
      line = { ...line, right: Math.max(line.right, piece.right) };
      return placeScript(piece, line);
    }
    const next = pieces[index + 1];
    if (next && isScriptOf(piece, next)) return placeScript(piece, next);
    line = piece;
    return piece;
  });
}

function placeScript(piece: Segment, line: Segment): Segment {
  const shift = (piece.baseline - line.baseline) / line.size;
  const isShifted = Math.abs(shift) > SMALLEST_SCRIPT_SHIFT;
  const digits = shift > 0 ? RAISED_DIGITS : LOWERED_DIGITS;
  const text = piece.text.replace(/\d/g, (digit) => digits[Number(digit)] ?? digit);
  return { ...piece, baseline: line.baseline, text: isShifted ? text : piece.text };
}

function isScriptOf(piece: Segment, line: Segment): boolean {
  const gap = Math.max(piece.left - line.right, line.left - piece.right);
  return (
    piece.text.length <= LONGEST_SCRIPT &&
    piece.size < LARGEST_SCRIPT * line.size &&
    Math.abs(piece.baseline - line.baseline) < WIDEST_SCRIPT_SHIFT * line.size &&
    Math.abs(gap) < WIDEST_OVERLAP * line.size
  );
}

function groupIntoRows<T extends Box>(boxes: T[]): T[][] {
  const rows: { baseline: number; size: number; boxes: T[] }[] = [];
  for (const box of boxes.toSorted((a, b) => b.baseline - a.baseline)) {
    const row = rows
      .slice(-OPEN_ROWS)
      .find(
        ({ baseline, size, boxes: others }) =>
          baseline - box.baseline <= WIDEST_BASELINE_SHIFT * Math.max(size, box.size) &&
          !others.some((other) => overlaps(other, box)),
      );
    if (!row) {
      rows.push({ baseline: box.baseline, size: box.size, boxes: [box] });
      continue;
    }
    row.boxes.push(box);
    if (box.size > row.size) {
      row.size = box.size;
      row.baseline = box.baseline;
    }
  }
  return rows.map((row) => row.boxes.toSorted((a, b) => a.left - b.left));
}

function overlaps(first: Box, second: Box): boolean {
  const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
  return width > WIDEST_OVERLAP * Math.min(first.size, second.size);
}

function joinIntoSegments(row: Segment[]): Segment[] {
  const segments: Segment[] = [];
  for (const piece of row) {
    const last = segments.at(-1);
    if (!last || piece.left - last.right > COLUMN_GAP * Math.max(last.size, piece.size)) {
      segments.push({ ...piece });
      continue;
    }
    const hasGap = piece.left - last.right > WORD_GAP * Math.min(last.size, piece.size);
    const needsSpace = hasGap && !/\s$/.test(last.text) && !/^\s/.test(piece.text);
    last.text += needsSpace ? ` ${piece.text}` : piece.text;
    last.right = Math.max(last.right, piece.right);
    last.size = Math.max(last.size, piece.size);
    last.order = Math.min(last.order, piece.order);
  }
  return segments
    .map((segment) => ({ ...segment, text: segment.text.trim() }))
    .filter(({ text }) => text !== '');
}

function splitIntoBlocks(segments: Segment[]): Segment[][] {
  const gutter = findGutter(segments);
  if (gutter === null) return [segments];
  const blocks: Segment[][] = [];
  let band: Segment[] = [];
  let wide: Segment[] = [];
  const closeBlocks = () => {
    blocks.push(wide, ...splitBand(band, gutter));
    band = [];
    wide = [];
  };
  for (const row of groupIntoRows(segments)) {
    if (!row.some((segment) => crosses(segment, gutter))) {
      band.push(...row);
      continue;
    }
    if (band.length > 0) closeBlocks();
    wide.push(...row);
  }
  closeBlocks();
  return blocks;
}

function splitBand(band: Segment[], gutter: number): Segment[][] {
  const { left, right } = splitAt(band, gutter);
  const sides = band.toSorted((a, b) => a.order - b.order).map((segment) => segment.left >= gutter);
  const switchCount = sides.filter((side, index) => index > 0 && side !== sides[index - 1]).length;
  const isWrittenInColumns = switchCount <= (band.length > 2 * FEWEST_COLUMN_LINES ? 2 : 1);
  return isWrittenInColumns && [left, right].every((side) => side.length > 1 && isProse(side))
    ? [...splitIntoBlocks(left), ...splitIntoBlocks(right)]
    : [band];
}

function findGutter(segments: Segment[]): number | null {
  const edges = Map.groupBy(segments, ({ left }) => Math.floor(left));
  let best: { edge: number; score: number } | null = null;
  for (const [edge, { length }] of edges) {
    if (length < FEWEST_COLUMN_LINES / 2) continue;
    const { left, right, crossing } = splitAt(segments, edge);
    const isBesideProse = [left, right].every(
      (side) => side.length >= FEWEST_COLUMN_LINES && isProse(side),
    );
    const score = Math.min(left.length, right.length) - crossing.length;
    if (isBesideProse && score > (best?.score ?? 0)) best = { edge, score };
  }
  return best?.edge ?? null;
}

function splitAt(segments: Segment[], gutter: number) {
  return {
    left: segments.filter((segment) => segment.left < gutter && !crosses(segment, gutter)),
    right: segments.filter((segment) => segment.left >= gutter),
    crossing: segments.filter((segment) => crosses(segment, gutter)),
  };
}

function crosses({ left, right }: Segment, gutter: number): boolean {
  return left < gutter && right > gutter;
}

function isProse(segments: Segment[]): boolean {
  const characterCount = segments.reduce((total, { text }) => total + text.length, 0);
  return characterCount >= SHORTEST_PROSE_LINE * segments.length;
}

function writeBlock(segments: Segment[]): string {
  const rows = groupIntoRows(segments);
  const baselines = rows.map((row) => Math.max(...row.map(({ baseline }) => baseline)));
  const distances = baselines.map((baseline, index) => (baselines[index - 1] ?? baseline) - baseline);
  const sorted = distances.slice(1).toSorted((a, b) => a - b);
  const usualDistance = sorted[Math.floor(sorted.length / 2)] ?? 0;
  return rows
    .map((row, index) => {
      const isNewParagraph = (distances[index] ?? 0) > PARAGRAPH_GAP * usualDistance;
      return (isNewParagraph ? '\n' : '') + row.map(({ text }) => text).join('\t');
    })
    .join('\n');
}
