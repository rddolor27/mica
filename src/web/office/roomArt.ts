import type { RoomColours } from './colours.ts';
import { drawDecor } from './decorArt.ts';
import { drawRug } from './furniture.ts';
import { drawSprite, fill, type Brush, type Sprite } from './pixels.ts';
import { WALL_BOTTOM, type RoomPlan } from './roomPlan.ts';
import type { FloorPattern, Theme, WallPattern } from './themes.ts';

type PatternArt = (brush: Brush, plan: RoomPlan, colours: RoomColours) => void;

const PLANK_HEIGHT = 8;
const PLANK_LENGTH = 52;
const TILE_WIDTH = 24;
const TILE_HEIGHT = 14;
const CARPET_LINE = 6;
const BRICK_WIDTH = 12;
const BRICK_HEIGHT = 6;
const PANEL_WIDTH = 26;

const TILE_EDGE: Sprite = [
  'x......................x',
  '.x....................x.',
  '..xx................xx..',
  '....xx............xx....',
  '......xx........xx......',
  '........xx....xx........',
  '..........xxxx..........',
  '...........x............',
  '...........x............',
  '...........x............',
  '...........x............',
  '...........x............',
  '...........x............',
  '...........x............',
];

const WALL_ART: Record<WallPattern, PatternArt> = {
  stripes: drawStripes,
  bricks: drawBricks,
  panels: drawPanels,
  sheets: drawWallSheets,
};

const FLOOR_ART: Record<FloorPattern, PatternArt> = {
  planks: drawPlanks,
  hexagons: drawTiles,
  sheets: drawFloorSheets,
  carpet: drawCarpet,
};

export function drawRoom(brush: Brush, plan: RoomPlan, theme: Theme): void {
  const { colours, floorPattern, wallPattern, rugShape } = theme;
  const { width, height } = plan;
  fill(brush, colours.wall, 0, 0, width, WALL_BOTTOM);
  WALL_ART[wallPattern](brush, plan, colours);
  drawWallEdges(brush, width, colours);
  fill(brush, colours.floor, 0, WALL_BOTTOM, width, height - WALL_BOTTOM);
  FLOOR_ART[floorPattern](brush, plan, colours);
  fill(brush, colours.floorShade, 0, WALL_BOTTOM, width, 2);
  for (const decor of plan.wallDecor) drawDecor(brush, decor, colours);
  for (const { centre, rowTop } of plan.seats.values()) {
    brush.save();
    brush.translate(0, rowTop);
    drawRug(brush, centre, rugShape, colours);
    brush.restore();
  }
}

function drawWallEdges(brush: Brush, width: number, colours: RoomColours): void {
  fill(brush, colours.wallTop, 0, 0, width, 3);
  fill(brush, colours.outline, 0, 3, width, 1);
  fill(brush, colours.rail, 0, 4, width, 1);
  fill(brush, colours.skirting, 0, WALL_BOTTOM - 4, width, 3);
  fill(brush, colours.skirtingShade, 0, WALL_BOTTOM - 1, width, 1);
}

function drawStripes(brush: Brush, { width }: RoomPlan, colours: RoomColours): void {
  for (let left = 0; left < width; left += 8) {
    fill(brush, colours.wallStripe, left, 3, 4, WALL_BOTTOM - 3);
  }
}

function drawBricks(brush: Brush, { width }: RoomPlan, colours: RoomColours): void {
  for (let row = 0; row * BRICK_HEIGHT < WALL_BOTTOM; row++) {
    const top = 5 + row * BRICK_HEIGHT;
    fill(brush, colours.wallTop, 0, top, width, 1);
    for (let left = (row % 2) * (BRICK_WIDTH / 2); left < width; left += BRICK_WIDTH) {
      fill(brush, colours.wallTop, left, top, 1, BRICK_HEIGHT);
      if ((left * 7 + row * 5) % 11 === 0) {
        fill(brush, colours.rail, left + 1, top + 1, BRICK_WIDTH - 1, BRICK_HEIGHT - 1);
      }
    }
  }
}

function drawPanels(brush: Brush, { width }: RoomPlan, colours: RoomColours): void {
  for (let left = 3; left < width; left += PANEL_WIDTH) {
    fill(brush, colours.rail, left, 8, PANEL_WIDTH - 5, 1);
    fill(brush, colours.rail, left, 8, 1, 21);
    fill(brush, colours.wallTop, left, 29, PANEL_WIDTH - 5, 1);
    fill(brush, colours.wallTop, left + PANEL_WIDTH - 6, 9, 1, 21);
    fill(brush, colours.wallStripe, left + 1, 9, PANEL_WIDTH - 7, 20);
  }
}

function drawWallSheets(brush: Brush, { width }: RoomPlan, colours: RoomColours): void {
  for (let left = -20; left < width; left += 37) {
    for (let row = 5; row < WALL_BOTTOM; row++) {
      fill(brush, colours.wallStripe, left + Math.floor((WALL_BOTTOM - row) * 0.7), row, 14, 1);
      fill(brush, colours.rail, left + Math.floor((WALL_BOTTOM - row) * 0.7) + 14, row, 1, 1);
    }
  }
}

function drawPlanks(brush: Brush, { width, height }: RoomPlan, colours: RoomColours): void {
  for (let row = 0; WALL_BOTTOM + row * PLANK_HEIGHT < height; row++) {
    const top = WALL_BOTTOM + (row + 1) * PLANK_HEIGHT;
    const firstJoint = ((row * 31) % PLANK_LENGTH) - PLANK_LENGTH;
    for (let joint = firstJoint; joint < width; joint += PLANK_LENGTH) {
      fill(brush, colours.floorLight, joint + 8 + ((row * 7) % 9), top - 5, 14, 1);
      fill(brush, colours.floorLine, joint + 30, top - 3, 8, 1);
      fill(brush, colours.floorLine, joint, top - PLANK_HEIGHT, 1, PLANK_HEIGHT);
    }
    fill(brush, colours.floorLine, 0, top - 1, width, 1);
  }
}

function drawTiles(brush: Brush, { width, height }: RoomPlan, colours: RoomColours): void {
  for (let row = 0; WALL_BOTTOM + row * TILE_HEIGHT < height; row++) {
    const top = WALL_BOTTOM + row * TILE_HEIGHT;
    for (let column = -1; column * TILE_WIDTH < width; column++) {
      const left = column * TILE_WIDTH + (row % 2) * (TILE_WIDTH / 2);
      if ((row * 3 + column * 5) % 7 === 0) {
        fill(brush, colours.floorLight, left + TILE_WIDTH / 2 + 2, top + 7, TILE_WIDTH - 5, 5);
      }
      drawSprite(brush, TILE_EDGE, { x: colours.floorLine }, left, top);
    }
  }
}

function drawFloorSheets(brush: Brush, { width, height }: RoomPlan, colours: RoomColours): void {
  const slope = 0.55;
  for (let band = 0; band * 26 < height + width; band++) {
    const colour = band % 3 === 1 ? colours.floorLight : colours.floorLine;
    for (let x = 0; x < width; x += 2) {
      const bend = x > width * 0.62 ? (x - width * 0.62) * 0.8 : 0;
      const y = Math.round(WALL_BOTTOM + band * 26 - x * slope + bend);
      if (y > WALL_BOTTOM && y < height) fill(brush, colour, x, y, 2, band % 3 === 1 ? 3 : 1);
    }
  }
}

function drawCarpet(brush: Brush, { width, height }: RoomPlan, colours: RoomColours): void {
  for (let top = WALL_BOTTOM + 4; top < height; top += CARPET_LINE) {
    for (let left = (top / 2) % CARPET_LINE; left < width; left += CARPET_LINE) {
      fill(brush, colours.floorLight, Math.floor(left), top, 2, 1);
    }
  }
  fill(brush, colours.floorLine, 6, WALL_BOTTOM + 6, width - 12, 1);
  fill(brush, colours.floorLine, 6, height - 6, width - 12, 1);
  fill(brush, colours.floorLine, 6, WALL_BOTTOM + 6, 1, height - WALL_BOTTOM - 12);
  fill(brush, colours.floorLine, width - 7, WALL_BOTTOM + 6, 1, height - WALL_BOTTOM - 12);
}
