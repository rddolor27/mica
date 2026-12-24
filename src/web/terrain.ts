/*
 * The noise, the contour lines and the grain are adapted from Basalt
 * (https://github.com/jesdga95/basalt, serve/web/share.js).
 * MIT License, Copyright (c) 2026 Jesús Gulfo. See THIRD_PARTY_NOTICES.md.
 */
import { createElement } from './dom.ts';

const CELL_PX = 6;
const LINE_COUNT = 34;
const FEATURE_PX = 420;
const BEND_PX = 720;
const BEND_STRENGTH = 0.5;
const NOISE_SHARE = 0.62;
const NOISE_GRID = 256;
const NOISE_LAYERS = 5;
const SHADES = 8;
const GRAIN_PX = 128;
const GRAIN_ALPHA = 5;
const GLOW_COLOURS = [
  [20, 98, 66],
  [45, 190, 126],
  [172, 255, 212],
] as const;

type Edge = 0 | 1 | 2 | 3;

const EDGES_CROSSED: [Edge, Edge][][] = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[3, 0], [2, 1]],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[0, 1], [3, 2]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

export type Hill = {
  x: number;
  y: number;
  lengthPx: number;
  widthPx: number;
  angle: number;
  height: number;
};

export type Terrain = {
  widthPx: number;
  heightPx: number;
  seed: number;
  hills: Hill[];
  findGlow(x: number, y: number, level: number): number;
  findStrength(x: number, y: number): number;
};

type HeightField = { heights: Float32Array; columns: number; rows: number };

type Line = { path: Path2D; colour: string; widthPx: number };

export function drawTerrain(canvas: HTMLCanvasElement, terrain: Terrain): void {
  const { widthPx, heightPx } = terrain;
  canvas.width = Math.round(widthPx * devicePixelRatio);
  canvas.height = Math.round(heightPx * devicePixelRatio);
  const brush = canvas.getContext('2d');
  if (!brush) return;
  brush.scale(devicePixelRatio, devicePixelRatio);
  brush.lineCap = 'round';
  const field = createHeightField(terrain);
  const lowest = field.heights.reduce((low, height) => Math.min(low, height), Infinity);
  const highest = field.heights.reduce((high, height) => Math.max(high, height), -Infinity);
  for (let index = 0; index < LINE_COUNT; index++) {
    const level = index / (LINE_COUNT - 1);
    const height = lowest + (highest - lowest) * (0.06 + 0.9 * level);
    for (const { path, colour, widthPx: lineWidthPx } of traceLines(field, height, level, terrain)) {
      brush.strokeStyle = colour;
      brush.lineWidth = lineWidthPx;
      brush.stroke(path);
    }
  }
  brush.fillStyle = brush.createPattern(createGrain(), 'repeat') ?? 'transparent';
  brush.fillRect(0, 0, widthPx, heightPx);
}

function createHeightField({ widthPx, heightPx, seed, hills }: Terrain): HeightField {
  const readNoise = createNoise(seed);
  const columns = Math.ceil(widthPx / CELL_PX) + 2;
  const rows = Math.ceil(heightPx / CELL_PX) + 2;
  const heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = column * CELL_PX;
      const y = row * CELL_PX;
      const bendX = (readNoise(x / BEND_PX + 9, y / BEND_PX) - 0.5) * BEND_STRENGTH;
      const bendY = (readNoise(x / BEND_PX, y / BEND_PX + 17) - 0.5) * BEND_STRENGTH;
      const ground = readNoise(x / FEATURE_PX + bendX, y / FEATURE_PX + bendY) * NOISE_SHARE;
      heights[row * columns + column] = hills.reduce(
        (height, hill) => height + measureHill(hill, x, y),
        ground,
      );
    }
  }
  return { heights, columns, rows };
}

function measureHill(hill: Hill, x: number, y: number): number {
  const across = x - hill.x;
  const down = y - hill.y;
  const along = (across * Math.cos(hill.angle) + down * Math.sin(hill.angle)) / hill.lengthPx;
  const aside = (down * Math.cos(hill.angle) - across * Math.sin(hill.angle)) / hill.widthPx;
  return hill.height * Math.exp(-(along * along + aside * aside));
}

function traceLines(
  { heights, columns, rows }: HeightField,
  height: number,
  level: number,
  { findGlow, findStrength }: Terrain,
): Iterable<Line> {
  const lines = new Map<string, Line>();
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const topLeft = heights[row * columns + column] ?? 0;
      const topRight = heights[row * columns + column + 1] ?? 0;
      const bottomRight = heights[(row + 1) * columns + column + 1] ?? 0;
      const bottomLeft = heights[(row + 1) * columns + column] ?? 0;
      const corners =
        (topLeft > height ? 8 : 0) +
        (topRight > height ? 4 : 0) +
        (bottomRight > height ? 2 : 0) +
        (bottomLeft > height ? 1 : 0);
      const crossings = EDGES_CROSSED[corners] ?? [];
      if (crossings.length === 0) continue;
      const left = column * CELL_PX;
      const top = row * CELL_PX;
      const findPoint = (edge: Edge): [number, number] => {
        const share = (from: number, to: number) => (CELL_PX * (height - from)) / (to - from);
        if (edge === 0) return [left + share(topLeft, topRight), top];
        if (edge === 1) return [left + CELL_PX, top + share(topRight, bottomRight)];
        if (edge === 2) return [left + share(bottomLeft, bottomRight), top + CELL_PX];
        return [left, top + share(topLeft, bottomLeft)];
      };
      const glow = Math.round(findGlow(left, top, level) * SHADES) / SHADES;
      const strength = Math.round(findStrength(left, top) * SHADES) / SHADES;
      const key = `${glow}/${strength}`;
      const line = lines.get(key) ?? createLine(level, glow, strength);
      lines.set(key, line);
      for (const [from, to] of crossings) {
        line.path.moveTo(...findPoint(from));
        line.path.lineTo(...findPoint(to));
      }
    }
  }
  return lines.values();
}

function createLine(level: number, glow: number, strength: number): Line {
  const path = new Path2D();
  if (glow > 0) {
    const colour = `rgb(${mixGlow(glow).join(' ')} / ${(0.55 + 0.4 * glow) * strength})`;
    return { path, colour, widthPx: 1.7 };
  }
  const grey = Math.round(70 + 60 * level);
  const colour = `rgb(${grey - 8} ${grey + 4} ${grey + 16} / ${(0.28 + 0.35 * level) * strength})`;
  return { path, colour, widthPx: 1.1 };
}

function mixGlow(glow: number): number[] {
  const [deep, middle, bright] = GLOW_COLOURS;
  const [from, to, share] = glow <= 0.5 ? [deep, middle, glow * 2] : [middle, bright, glow * 2 - 1];
  return from.map((channel, index) => Math.round(channel + ((to[index] ?? 0) - channel) * share));
}

function createNoise(seed: number): (x: number, y: number) => number {
  const nextRandom = createRandom(seed);
  const values = Float32Array.from({ length: NOISE_GRID * NOISE_GRID }, nextRandom);
  const readValue = (x: number, y: number) =>
    values[(y & (NOISE_GRID - 1)) * NOISE_GRID + (x & (NOISE_GRID - 1))] ?? 0;
  const readLayer = (x: number, y: number) => {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const across = smooth(x - left);
    const down = smooth(y - top);
    const upper = readValue(left, top) * (1 - across) + readValue(left + 1, top) * across;
    const lower = readValue(left, top + 1) * (1 - across) + readValue(left + 1, top + 1) * across;
    return upper * (1 - down) + lower * down;
  };
  return (x, y) => {
    let sum = 0;
    for (let layer = 0; layer < NOISE_LAYERS; layer++) {
      sum += readLayer(x * 2 ** layer, y * 2 ** layer) / 2 ** (layer + 1);
    }
    return sum / 0.97;
  };
}

function createGrain(): HTMLCanvasElement {
  const canvas = createElement('canvas', { width: GRAIN_PX, height: GRAIN_PX });
  const brush = canvas.getContext('2d');
  const nextRandom = createRandom(7);
  const grain = new ImageData(GRAIN_PX, GRAIN_PX);
  for (let at = 0; at < grain.data.length; at += 4) {
    grain.data.fill(nextRandom() < 0.5 ? 0 : 255, at, at + 3);
    grain.data[at + 3] = GRAIN_ALPHA;
  }
  brush?.putImageData(grain, 0, 0);
  return canvas;
}

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function smooth(share: number): number {
  const inside = Math.min(1, Math.max(0, share));
  return inside * inside * (3 - 2 * inside);
}
