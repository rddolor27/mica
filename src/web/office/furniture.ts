import { isOwnAgent } from '../../shared/agents.ts';
import type { RoleId, StandardRoleId } from '../../shared/events.ts';
import { pick, turnIntoNumber } from './choices.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';
import type { RugShape } from './themes.ts';

export const DESK_TOP = 59;

const DESK_HALF_WIDTH = 23;
const RUG_TOP = 56;
const RUG_HEIGHT = 29;
const RUG_HALF_WIDTH = 32;
const RUG_STEPS: Record<RugShape, number> = { square: 0, hexagon: 14, cut: 5 };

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

const CACTUS: Sprite = [
  '...oo....',
  '..ouuo.o.',
  'o.ouuoouo',
  'uoouuouuo',
  'ouuuuuoo.',
  '.oouuo...',
  '.oooooo..',
  '.ommmmo..',
  '..oooo...',
];

const TROPHY: Sprite = [
  '.oooooo..',
  'oyyyyyyo.',
  'oyoqyoyo.',
  '.oyqyyo..',
  '..oyyo...',
  '...oo....',
  '..oyyo...',
  '.ommmmo..',
  '.oooooo..',
];

const BOOK_PILE: Sprite = [
  '..ooooooo',
  '..oyyyyyo',
  '.oooooooo',
  '.oqqqqqo.',
  'oooooooo.',
  'ouuuuuuuo',
  'oooooooo.',
  '.ommmmmmo',
  '.oooooooo',
];

const DESK_LAMP: Sprite = [
  '..oooo...',
  '.oyyyyo..',
  'oyyyyyyo.',
  'ooooogoo.',
  '.....go..',
  '....og...',
  '....go...',
  '..oooooo.',
  '..ommmmo.',
];

type DeskShape = 'command' | 'drawers' | 'table' | 'bench' | 'sheets';

type DeskStyle = { shape: DeskShape; item: Sprite };

const DESK_STYLES: Record<StandardRoleId, DeskStyle> = {
  orchestrator: { shape: 'command', item: DESK_BELL },
  'business-analyst': { shape: 'drawers', item: DESK_LAMP },
  writer: { shape: 'table', item: PENCIL_CUP },
  qa: { shape: 'bench', item: RUBBER_DUCK },
};

const OWN_SHAPES: DeskShape[] = ['sheets', 'table', 'drawers'];

const OWN_ITEMS = [CACTUS, TROPHY, BOOK_PILE, DESK_LAMP, RUBBER_DUCK, PENCIL_CUP];

export function drawRug(
  brush: Brush,
  centre: number,
  shape: RugShape,
  colours: RoomColours,
): void {
  const steps = RUG_STEPS[shape];
  const stepWidth = shape === 'hexagon' ? 1 : 2;
  for (let row = 0; row < RUG_HEIGHT; row++) {
    const fromEdge = Math.min(row, RUG_HEIGHT - 1 - row);
    const halfWidth = RUG_HALF_WIDTH - Math.max(0, steps - fromEdge) * stepWidth;
    const top = RUG_TOP + row;
    fill(brush, colours.floorShade, centre - halfWidth, top + 1, halfWidth * 2, 1);
    fill(brush, colours.rugShade, centre - halfWidth, top, halfWidth * 2, 1);
    if (fromEdge >= 2) fill(brush, colours.rug, centre - halfWidth + 2, top, halfWidth * 2 - 4, 1);
  }
}

export function drawChair(brush: Brush, centre: number, colours: RoomColours): void {
  fill(brush, colours.outline, centre - 10, 45, 20, 18);
  fill(brush, colours.outline, centre - 9, 44, 18, 1);
  fill(brush, colours.chair, centre - 9, 45, 18, 18);
  fill(brush, colours.chairLight, centre - 8, 46, 16, 2);
}

export function drawDesk(
  brush: Brush,
  roleId: RoleId,
  centre: number,
  colours: RoomColours,
): void {
  const { shape, item } = findDeskStyle(roleId);
  const halfWidth = shape === 'command' ? DESK_HALF_WIDTH + 5 : DESK_HALF_WIDTH;
  const left = centre - halfWidth;
  const width = halfWidth * 2;
  const top = shape === 'bench' ? colours.paperShade : colours.wood;
  const topLight = shape === 'bench' ? colours.paper : colours.woodLight;
  fill(brush, colours.floorShade, left + 1, 81, width, 2);
  if (shape === 'table') drawTableLegs(brush, left, width, colours);
  else fill(brush, colours.outline, left, DESK_TOP - 1, width, 23);
  fill(brush, colours.outline, left, DESK_TOP - 1, width, 13);
  fill(brush, top, left + 1, DESK_TOP, width - 2, 11);
  fill(brush, topLight, left + 1, DESK_TOP, width - 2, 1);
  fill(brush, topLight, left + 6, DESK_TOP + 4, 9, 1);
  fill(brush, topLight, left + 30, DESK_TOP + 8, 8, 1);
  fill(brush, colours.woodDeep, left + 1, DESK_TOP + 11, width - 2, 1);
  DESK_FRONTS[shape](brush, left, width, colours);
  drawSprite(brush, item, DESK_ITEM_COLOURS, centre + 13, DESK_TOP - 4);
}

function findDeskStyle(roleId: RoleId): DeskStyle {
  if (!isOwnAgent(roleId)) return DESK_STYLES[roleId];
  return {
    shape: pick(OWN_SHAPES, turnIntoNumber(`desk ${roleId}`)),
    item: pick(OWN_ITEMS, turnIntoNumber(`item ${roleId}`)),
  };
}

type DeskFront = (brush: Brush, left: number, width: number, colours: RoomColours) => void;

const FRONT_TOP = DESK_TOP + 12;

const DESK_FRONTS: Record<DeskShape, DeskFront> = {
  command: drawCommandFront,
  drawers: drawDrawersFront,
  table: () => {},
  bench: drawBenchFront,
  sheets: drawSheetsFront,
};

function drawDrawersFront(brush: Brush, left: number, width: number, colours: RoomColours): void {
  fill(brush, colours.woodDark, left + 1, FRONT_TOP, width - 2, 9);
  for (const drawerLeft of [left + 3, left + width - 15]) {
    drawFramedBox(brush, colours.woodDeep, colours.wood, drawerLeft, FRONT_TOP + 1, 12, 7);
    fill(brush, SIGNAL.attention, drawerLeft + 5, FRONT_TOP + 4, 2, 1);
  }
}

function drawCommandFront(brush: Brush, left: number, width: number, colours: RoomColours): void {
  fill(brush, colours.woodDark, left + 1, FRONT_TOP, width - 2, 9);
  fill(brush, colours.woodDeep, left + 1, FRONT_TOP + 7, width - 2, 2);
  fill(brush, SIGNAL.goodShade, left + 4, FRONT_TOP + 3, width - 8, 1);
  const middle = left + width / 2;
  for (const [row, halfWidth] of [2, 4, 5, 5, 4, 2].entries()) {
    fill(brush, SIGNAL.attention, middle - halfWidth, FRONT_TOP + 1 + row, halfWidth * 2, 1);
  }
  fill(brush, colours.woodDark, middle - 2, FRONT_TOP + 3, 4, 2);
}

function drawBenchFront(brush: Brush, left: number, width: number, colours: RoomColours): void {
  fill(brush, colours.metal, left + 1, FRONT_TOP, width - 2, 9);
  fill(brush, colours.metalDark, left + 1, FRONT_TOP + 7, width - 2, 2);
  for (let x = left + 4; x < left + width - 6; x += 7) {
    fill(brush, colours.metalLight, x, FRONT_TOP + 2, 4, 4);
    fill(brush, colours.metalDark, x + 1, FRONT_TOP + 3, 2, 2);
  }
}

function drawSheetsFront(brush: Brush, left: number, width: number, colours: RoomColours): void {
  fill(brush, colours.woodDeep, left + 1, FRONT_TOP, width - 2, 9);
  for (const [index, row] of [1, 3, 5, 7].entries()) {
    const colour = index === 1 ? SIGNAL.good : colours.woodLight;
    fill(brush, colour, left + 3 + index * 2, FRONT_TOP + row, width - 10 - (index % 2) * 5, 1);
  }
}

function drawTableLegs(brush: Brush, left: number, width: number, colours: RoomColours): void {
  for (const legLeft of [left + 2, left + width - 6]) {
    drawFramedBox(brush, colours.outline, colours.wood, legLeft, FRONT_TOP, 4, 10);
  }
  drawFramedBox(brush, colours.outline, colours.pot, left + 12, FRONT_TOP + 4, 12, 6);
  fill(brush, colours.paper, left + 13, FRONT_TOP + 3, 10, 2);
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
