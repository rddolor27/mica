import { isOwnAgent } from '../../shared/agents.ts';
import type { RoleId, StandardRoleId } from '../../shared/events.ts';
import { pick, turnIntoNumber } from './choices.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';

export const DESK_TOP = 59;

const DESK_HALF_WIDTH = 23;

const DESK_ITEM_COLOURS = {
  o: '#0b100e',
  y: '#8fe3bb',
  q: '#e4ebe8',
  g: '#97a5a0',
  G: '#e4ebe8',
  m: '#6d7a76',
  M: '#55625d',
  r: '#e4ebe8',
  u: '#45b881',
};

const DESK_BELL: Sprite = [
  '....o....',
  '...ogo...',
  '..oGGgo..',
  '.oGGgggo.',
  '.oGggggo.',
  '.oggggqo.',
  'ooooooooo',
  '.oMMMMMo.',
  '..ooooo..',
];

const PENCIL_CUP: Sprite = [
  '.y..r....',
  '.y.or.u..',
  'oyoor.uo.',
  'oyo.rouo.',
  'ommmmmmo.',
  'ommmmmMo.',
  'ommmmmMo.',
  'ommmmmMo.',
  '.oooooo..',
];

const RUBBER_DUCK: Sprite = [
  '..oooo...',
  '.oyyyyo..',
  '.oyyoyqqo',
  '.oyyyyoo.',
  'oooyyyo..',
  'oyoyyyyo.',
  'oyyyyyqo.',
  '.oyyyqo..',
  '..oooo...',
];

const DESK_ITEMS: Record<StandardRoleId, Sprite> = {
  orchestrator: DESK_BELL,
  'business-analyst': PENCIL_CUP,
  writer: PENCIL_CUP,
  qa: RUBBER_DUCK,
};

export function drawRug(brush: Brush, centre: number, colours: RoomColours): void {
  const left = centre - 31;
  fill(brush, colours.floorShade, left, 57, 62, 29);
  fill(brush, colours.rugShade, left, 56, 62, 29);
  fill(brush, colours.rug, left + 2, 58, 58, 25);
  for (let x = left + 4; x < left + 58; x += 4) fill(brush, colours.rugShade, x, 81, 2, 1);
}

export function drawChair(brush: Brush, centre: number, colours: RoomColours): void {
  fill(brush, colours.outline, centre - 10, 45, 20, 18);
  fill(brush, colours.outline, centre - 9, 44, 18, 1);
  fill(brush, colours.chair, centre - 9, 45, 18, 18);
  fill(brush, colours.chairLight, centre - 8, 46, 16, 2);
}

export function drawDesk(brush: Brush, centre: number, colours: RoomColours): void {
  const left = centre - DESK_HALF_WIDTH;
  const width = DESK_HALF_WIDTH * 2;
  fill(brush, colours.floorShade, left + 1, 81, width, 2);
  fill(brush, colours.outline, left, DESK_TOP - 1, width, 23);
  fill(brush, colours.wood, left + 1, DESK_TOP, width - 2, 11);
  fill(brush, colours.woodLight, left + 1, DESK_TOP, width - 2, 1);
  fill(brush, colours.woodLight, left + 6, DESK_TOP + 4, 9, 1);
  fill(brush, colours.woodLight, left + 30, DESK_TOP + 8, 8, 1);
  fill(brush, colours.woodDeep, left + 1, DESK_TOP + 11, width - 2, 1);
  fill(brush, colours.woodDark, left + 1, DESK_TOP + 12, width - 2, 9);
  drawFramedBox(brush, colours.woodDeep, colours.wood, left + 3, DESK_TOP + 13, 12, 7);
  drawFramedBox(brush, colours.woodDeep, colours.wood, left + width - 15, DESK_TOP + 13, 12, 7);
  fill(brush, SIGNAL.attention, left + 8, DESK_TOP + 16, 2, 1);
  fill(brush, SIGNAL.attention, left + width - 10, DESK_TOP + 16, 2, 1);
}

export function drawDeskItem(brush: Brush, roleId: RoleId, centre: number): void {
  const item = isOwnAgent(roleId)
    ? pick(Object.values(DESK_ITEMS), turnIntoNumber(roleId))
    : DESK_ITEMS[roleId];
  drawSprite(brush, item, DESK_ITEM_COLOURS, centre + 13, DESK_TOP - 4);
}

export function drawClosedLaptop(brush: Brush, centre: number, colours: RoomColours): void {
  drawFramedBox(brush, colours.outline, colours.metal, centre - 21, DESK_TOP + 2, 13, 7);
  fill(brush, colours.metalLight, centre - 20, DESK_TOP + 3, 11, 1);
  fill(brush, colours.metalLight, centre - 15, DESK_TOP + 5, 2, 1);
}

export function drawOpenLaptop(
  brush: Brush,
  centre: number,
  colours: RoomColours,
  lightColour: string,
): void {
  fill(brush, lightColour, centre - 9, DESK_TOP + 2, 18, 1);
  drawFramedBox(brush, colours.outline, colours.metal, centre - 10, DESK_TOP + 3, 20, 10);
  fill(brush, colours.metalLight, centre - 9, DESK_TOP + 4, 18, 1);
  fill(brush, lightColour, centre - 1, DESK_TOP + 7, 2, 2);
}

export function drawMug(brush: Brush, centre: number, colours: RoomColours): void {
  drawFramedBox(brush, colours.outline, colours.paper, centre - 3, DESK_TOP + 1, 7, 7);
  drawFramedBox(brush, colours.outline, colours.wood, centre + 3, DESK_TOP + 2, 4, 4);
  fill(brush, colours.woodDeep, centre - 2, DESK_TOP + 2, 5, 1);
  fill(brush, colours.paperShade, centre + 1, DESK_TOP + 3, 2, 4);
}

export function drawOpenPages(
  brush: Brush,
  centre: number,
  colours: RoomColours,
  turnPhase: number,
): void {
  const top = DESK_TOP + 2;
  drawFramedBox(brush, colours.outline, colours.paper, centre - 12, top, 12, 10);
  drawFramedBox(brush, colours.outline, colours.paper, centre, top, 12, 10);
  fill(brush, colours.paperShade, centre - 2, top + 1, 1, 8);
  fill(brush, colours.paperShade, centre + 1, top + 1, 1, 8);
  drawTextLines(brush, centre - 10, top + 2, 7, colours);
  drawTextLines(brush, centre + 3, top + 2, 7, colours);
  if (turnPhase === 1) {
    drawFramedBox(brush, colours.outline, colours.paper, centre, top - 4, 9, 12);
    fill(brush, colours.paperShade, centre + 1, top - 3, 2, 10);
  }
  if (turnPhase === 2) {
    drawFramedBox(brush, colours.outline, colours.paper, centre - 8, top - 4, 9, 12);
    fill(brush, colours.paperShade, centre - 2, top - 3, 2, 10);
  }
}

export function drawCheckedPage(
  brush: Brush,
  centre: number,
  colours: RoomColours,
  tickCount: number,
): void {
  const top = DESK_TOP + 1;
  drawFramedBox(brush, colours.outline, colours.paper, centre - 9, top, 17, 11);
  for (let line = 0; line < 4; line++) {
    fill(brush, colours.ink, centre - 4, top + 2 + line * 2, line % 2 === 0 ? 10 : 8, 1);
    const isTicked = line < tickCount;
    const boxColour = isTicked ? SIGNAL.goodShade : colours.paperShade;
    fill(brush, boxColour, centre - 7, top + 2 + line * 2, 2, 1);
  }
}

export function drawMagnifier(brush: Brush, left: number, top: number, colours: RoomColours): void {
  fill(brush, colours.outline, left + 1, top, 6, 8);
  fill(brush, colours.outline, left, top + 1, 8, 6);
  fill(brush, colours.waterLight, left + 2, top + 1, 4, 6);
  fill(brush, colours.waterLight, left + 1, top + 2, 6, 4);
  fill(brush, SIGNAL.light, left + 2, top + 2, 2, 2);
}

function drawTextLines(
  brush: Brush,
  left: number,
  top: number,
  width: number,
  colours: RoomColours,
): void {
  fill(brush, colours.ink, left, top, width, 1);
  fill(brush, colours.ink, left, top + 2, width - 2, 1);
  fill(brush, colours.ink, left, top + 4, width, 1);
}
