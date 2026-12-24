import { findElement } from './dom.ts';
import { drawTerrain, smooth } from './terrain.ts';

const SEED = 20261224;
const GLOWS_ABOVE = 0.66;
const LINE_STRENGTH = 0.6;
const RESIZE_PAUSE_MS = 120;

export function prepareStartTerrain(): void {
  const canvas = findElement<HTMLCanvasElement>('start-terrain');
  let pauseMs = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => drawStartTerrain(canvas), pauseMs);
    pauseMs = RESIZE_PAUSE_MS;
  }).observe(canvas);
}

function drawStartTerrain(canvas: HTMLCanvasElement): void {
  const { clientWidth: widthPx, clientHeight: heightPx } = canvas;
  if (widthPx === 0) return;
  drawTerrain(canvas, {
    widthPx,
    heightPx,
    seed: SEED,
    hills: [
      {
        x: widthPx * 0.86,
        y: heightPx * 0.8,
        lengthPx: widthPx * 0.3,
        widthPx: heightPx * 0.2,
        angle: 0.6,
        height: 0.5,
      },
    ],
    findGlow: (_x, _y, level) => (level - GLOWS_ABOVE) / (1 - GLOWS_ABOVE),
    findStrength(x, y) {
      const fromMiddle = Math.hypot(
        (x - widthPx / 2) / (widthPx * 0.36),
        (y - heightPx / 2) / (heightPx * 0.32),
      );
      return LINE_STRENGTH * (0.12 + 0.88 * smooth((fromMiddle - 0.55) / 0.7));
    },
  });
}
