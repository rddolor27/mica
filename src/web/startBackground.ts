import { redrawOnNewColour } from './colour/mainColour.ts';
import { findElement } from './dom.ts';
import { drawPiles, placePiles, type PileLayout } from './sheets.ts';

const RESIZE_PAUSE_MS = 120;
const GAP_SHARE = 0.03;
const PILES: PileLayout[] = [
  { across: 0.97, down: 0.2, reach: 0.8, sheetCount: 16, angle: 0.5, isColoured: false, strength: 0.4 },
  { across: 0, down: 0.24, reach: 1, sheetCount: 24, angle: 0.2, isColoured: false, strength: 0.55 },
  { across: 0.15, down: 0.86, reach: 0.5, sheetCount: 14, angle: 0.75, isColoured: false, strength: 0.45 },
  { across: 0.85, down: 0.76, reach: 0.88, sheetCount: 16, angle: 0.35, isColoured: true, strength: 1 },
];

export function prepareStartBackground(): void {
  const canvas = findElement<HTMLCanvasElement>('start-background');
  redrawOnNewColour(() => drawStartBackground(canvas));
  let pauseMs = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => drawStartBackground(canvas), pauseMs);
    pauseMs = RESIZE_PAUSE_MS;
  }).observe(canvas);
}

function drawStartBackground(canvas: HTMLCanvasElement): void {
  const size = { widthPx: canvas.clientWidth, heightPx: canvas.clientHeight };
  if (size.widthPx === 0) return;
  const fullReachPx = Math.min(size.widthPx * 0.36, size.heightPx * 0.34);
  drawPiles(canvas, size, placePiles(PILES, size, { fullReachPx, gapPx: fullReachPx * GAP_SHARE }));
}
