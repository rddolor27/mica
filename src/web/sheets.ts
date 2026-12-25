import { type Rgb, tintRgb } from './colour/tint.ts';

const SIDE_COUNT = 6;
const SIDE_ANGLE = (Math.PI * 2) / SIDE_COUNT;
const TILT = 0.42;
const SHORTEST_REACH = 0.76;
const REACH_DRIFT = 0.05;
const CHIP_COUNT = 3;
const TOP_LIFT_IN_GAPS = 2.6;
const STONE_SHADES: Rgb[] = [
  [44, 54, 50],
  [92, 108, 101],
  [140, 158, 150],
];
const BRIGHT_SHADES: Rgb[] = [
  [16, 74, 50],
  [45, 176, 118],
  [156, 247, 202],
];

export type Pile = {
  x: number;
  y: number;
  radiusPx: number;
  sheetCount: number;
  gapPx: number;
  angle: number;
  isColoured: boolean;
  strength: number;
};

export type PileLayout = Omit<Pile, 'x' | 'y' | 'radiusPx' | 'gapPx'> & {
  across: number;
  down: number;
  reach: number;
};

type Size = { widthPx: number; heightPx: number };

type Point = [x: number, y: number];

type Chip = { side: number; start: number; end: number; depth: number; fromSheet: number };

export function placePiles(
  layouts: PileLayout[],
  size: Size,
  { fullReachPx, gapPx }: { fullReachPx: number; gapPx: number },
): Pile[] {
  return layouts.map(({ across, down, reach, ...pile }) => ({
    ...pile,
    x: across * size.widthPx,
    y: down * size.heightPx,
    radiusPx: reach * fullReachPx,
    gapPx,
  }));
}

export function drawPiles(canvas: HTMLCanvasElement, size: Size, piles: Pile[]): void {
  canvas.width = Math.round(size.widthPx * devicePixelRatio);
  canvas.height = Math.round(size.heightPx * devicePixelRatio);
  const brush = canvas.getContext('2d');
  if (!brush) return;
  brush.scale(devicePixelRatio, devicePixelRatio);
  brush.lineJoin = 'round';
  for (const [index, pile] of piles.entries()) drawPile(brush, pile, createRandom(index + 1));
}

function drawPile(brush: CanvasRenderingContext2D, pile: Pile, nextRandom: () => number): void {
  const { sheetCount, gapPx, isColoured, strength } = pile;
  const shades = (isColoured ? BRIGHT_SHADES : STONE_SHADES).map(tintRgb);
  const chips = createChips(sheetCount, nextRandom);
  let reaches = Array.from({ length: SIDE_COUNT }, () => keepReach(0.8 + nextRandom() * 0.2));
  for (let sheet = 0; sheet < sheetCount; sheet++) {
    const isTop = sheet === sheetCount - 1;
    const share = sheet / Math.max(1, sheetCount - 1);
    const dropPx = isTop ? 0 : (sheetCount - 1 - sheet + TOP_LIFT_IN_GAPS) * gapPx;
    reaches = reaches.map((reach) => keepReach(reach + (nextRandom() - 0.5) * REACH_DRIFT));
    const outline = traceSheet(
      pile,
      reaches,
      chips.filter(({ fromSheet }) => sheet >= fromSheet),
      dropPx,
    );
    eraseSheetsBehind(brush, outline);
    brush.strokeStyle = `rgb(${mixShade(shades, share)} / ${strength})`;
    brush.lineWidth = isTop ? 1.6 : 1.1;
    brush.stroke(outline);
  }
}

function eraseSheetsBehind(brush: CanvasRenderingContext2D, outline: Path2D): void {
  brush.globalCompositeOperation = 'destination-out';
  brush.fill(outline);
  brush.globalCompositeOperation = 'source-over';
}

function createChips(sheetCount: number, nextRandom: () => number): Chip[] {
  return Array.from({ length: CHIP_COUNT }, (_, index) => {
    const start = 0.15 + nextRandom() * 0.35;
    return {
      side: (index * 2 + Math.floor(nextRandom() * 2)) % SIDE_COUNT,
      start,
      end: start + 0.12 + nextRandom() * 0.16,
      depth: 0.03 + nextRandom() * 0.04,
      fromSheet: Math.floor(nextRandom() * sheetCount),
    };
  });
}

function traceSheet(
  { x, y, radiusPx, angle }: Pile,
  reaches: number[],
  chips: Chip[],
  dropPx: number,
): Path2D {
  const corners = reaches.map((reach, side) =>
    findCorner(reach, reaches[(side + 1) % SIDE_COUNT] ?? reach, angle + side * SIDE_ANGLE),
  );
  const outline = new Path2D();
  for (const [side, end] of corners.entries()) {
    const start = corners.at(side - 1) ?? end;
    const chip = chips.find((candidate) => candidate.side === side);
    const points = chip ? [start, ...traceChip(start, end, chip, angle + side * SIDE_ANGLE)] : [start];
    for (const [across, down] of points) {
      outline.lineTo(x + across * radiusPx, y + down * radiusPx * TILT + dropPx);
    }
  }
  outline.closePath();
  return outline;
}

function findCorner(reach: number, nextReach: number, sideAngle: number): Point {
  const along = (nextReach - reach * Math.cos(SIDE_ANGLE)) / Math.sin(SIDE_ANGLE);
  return [
    reach * Math.cos(sideAngle) - along * Math.sin(sideAngle),
    reach * Math.sin(sideAngle) + along * Math.cos(sideAngle),
  ];
}

function traceChip(start: Point, end: Point, chip: Chip, sideAngle: number): Point[] {
  const findPoint = (share: number, slant: number, depth: number): Point => [
    start[0] + (end[0] - start[0]) * share - Math.cos(sideAngle + slant) * depth,
    start[1] + (end[1] - start[1]) * share - Math.sin(sideAngle + slant) * depth,
  ];
  const slant = SIDE_ANGLE / 2;
  return [
    findPoint(chip.start, 0, 0),
    findPoint(chip.start, -slant, chip.depth),
    findPoint(chip.end, slant, chip.depth),
    findPoint(chip.end, 0, 0),
  ];
}

function keepReach(reach: number): number {
  return Math.min(1, Math.max(SHORTEST_REACH, reach));
}

function mixShade(shades: Rgb[], share: number): string {
  const position = share * (shades.length - 1);
  const index = Math.min(shades.length - 2, Math.floor(position));
  const from = shades[index] ?? [];
  const to = shades[index + 1] ?? [];
  return from
    .map((channel, at) => Math.round(channel + ((to[at] ?? 0) - channel) * (position - index)))
    .join(' ');
}

function createRandom(seed: number): () => number {
  let state = seed * 7919;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
