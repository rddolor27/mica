import type { AgentId } from '../../shared/agents.ts';
import { redrawOnNewColour } from '../colour/mainColour.ts';
import { createElement } from '../dom.ts';
import { drawFront } from './characters.ts';
import { ROOM_COLOURS } from './colours.ts';
import { findLook } from './looks.ts';
import { createBrush, fill, sizeForScreen } from './pixels.ts';

const PORTRAIT_SIZE = 16;
const PIXEL_SIZE_PX = 2;

redrawOnNewColour(() => {
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas.portrait')) {
    drawPortrait(canvas, canvas.dataset.agentId as AgentId);
  }
});

export function createPortrait(agentId: AgentId): HTMLCanvasElement {
  const canvas = createElement('canvas', {
    className: 'portrait',
    ariaHidden: 'true',
    data: { agentId },
  });
  drawPortrait(canvas, agentId);
  return canvas;
}

function drawPortrait(canvas: HTMLCanvasElement, agentId: AgentId): void {
  const brush = createBrush(canvas);
  const look = findLook(agentId);
  sizeForScreen(brush, PORTRAIT_SIZE, PORTRAIT_SIZE, PIXEL_SIZE_PX);
  fill(brush, ROOM_COLOURS.rail, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
  drawFront(brush, look, PORTRAIT_SIZE / 2, 2, { eyes: 'ahead', mouth: 'smile' });
}
