import { STONE, type RoofItem } from './buildingLooks.ts';
import { ROOM_COLOURS as colours, SIGNAL } from './colours.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';

export const ROOF_HEIGHT = 34;
export const LOBBY_HEIGHT = 38;

const ROOF_TOP = 27;
const BRICK_WIDTH = 10;
const BRICK_HEIGHT = 5;
const DOOR_WIDTH = 30;
const SHOP_WINDOW_WIDTH = 34;
const SHOP_WINDOW_GAP = 14;
const BUSH_WIDTH = 16;

const ROOF_ITEM_ART: Record<RoofItem, (brush: Brush, centre: number) => void> = {
  waterTank: drawWaterTank,
  antenna: drawAntenna,
  airUnit: drawAirUnit,
  garden: drawRoofGarden,
  skylight: drawSkylight,
  flag: drawFlag,
};

export function drawRoof(brush: Brush, width: number, items: RoofItem[]): void {
  brush.clearRect(0, 0, width, ROOF_HEIGHT);
  for (const [index, item] of items.entries()) {
    const centre = Math.round((width * (index * 2 + 1)) / (items.length * 2));
    ROOF_ITEM_ART[item](brush, centre);
  }
  fill(brush, colours.outline, 0, ROOF_TOP, width, ROOF_HEIGHT - ROOF_TOP);
  fill(brush, STONE.trim, 1, ROOF_TOP + 1, width - 2, 4);
  fill(brush, STONE.trimShade, 1, ROOF_TOP + 5, width - 2, 2);
  for (let left = 6; left < width - 4; left += 12) {
    fill(brush, STONE.trimShade, left, ROOF_TOP + 2, 1, 3);
  }
}

export function drawLobby(brush: Brush, width: number): void {
  drawBricks(brush, width);
  const middle = Math.floor(width / 2);
  const firstWindow = middle - DOOR_WIDTH / 2 - SHOP_WINDOW_GAP - SHOP_WINDOW_WIDTH;
  for (let left = firstWindow; left > 6; left -= SHOP_WINDOW_WIDTH + SHOP_WINDOW_GAP) {
    drawShopWindow(brush, left);
    drawShopWindow(brush, width - left - SHOP_WINDOW_WIDTH);
  }
  drawEntrance(brush, middle - DOOR_WIDTH / 2);
  drawBush(brush, middle - DOOR_WIDTH / 2 - BUSH_WIDTH + 1);
  drawBush(brush, middle + DOOR_WIDTH / 2 - 1);
  fill(brush, colours.outline, 0, 0, width, 1);
  fill(brush, STONE.trimShade, 0, LOBBY_HEIGHT - 2, width, 2);
}

function drawBricks(brush: Brush, width: number): void {
  fill(brush, STONE.brick, 0, 0, width, LOBBY_HEIGHT);
  for (let row = 0; row * BRICK_HEIGHT < LOBBY_HEIGHT; row++) {
    const top = row * BRICK_HEIGHT;
    fill(brush, STONE.brickShade, 0, top, width, 1);
    for (let left = (row % 2) * (BRICK_WIDTH / 2); left < width; left += BRICK_WIDTH) {
      fill(brush, STONE.brickShade, left, top, 1, BRICK_HEIGHT);
      if ((left * 7 + row * 13) % 5 === 0) fill(brush, STONE.brickLight, left + 2, top + 2, 6, 1);
    }
  }
}

function drawShopWindow(brush: Brush, left: number): void {
  drawFramedBox(brush, colours.outline, STONE.trim, left, 9, SHOP_WINDOW_WIDTH, 22);
  fill(brush, colours.skyLow, left + 2, 11, SHOP_WINDOW_WIDTH - 4, 17);
  fill(brush, colours.sky, left + 2, 11, SHOP_WINDOW_WIDTH - 4, 7);
  for (let step = 0; step < 8; step++) fill(brush, colours.waterLight, left + 11 - step, 13 + step, 3, 1);
  fill(brush, STONE.trim, left + SHOP_WINDOW_WIDTH / 2 - 1, 11, 2, 17);
  fill(brush, STONE.trimShade, left + 1, 29, SHOP_WINDOW_WIDTH - 2, 1);
}

function drawEntrance(brush: Brush, left: number): void {
  drawFramedBox(brush, colours.outline, STONE.trim, left, 8, DOOR_WIDTH, LOBBY_HEIGHT - 8);
  drawFramedBox(brush, colours.outline, colours.woodDark, left + 3, 11, 12, LOBBY_HEIGHT - 11);
  drawFramedBox(brush, colours.outline, colours.woodDark, left + 15, 11, 12, LOBBY_HEIGHT - 11);
  for (const doorLeft of [left + 5, left + 17]) {
    fill(brush, colours.waterLight, doorLeft, 13, 8, 14);
    fill(brush, colours.water, doorLeft, 20, 8, 7);
  }
  fill(brush, SIGNAL.attention, left + 12, 28, 1, 3);
  fill(brush, SIGNAL.attention, left + 17, 28, 1, 3);
  fill(brush, colours.outline, left - 5, 3, DOOR_WIDTH + 10, 8);
  for (let stripe = 0; stripe < DOOR_WIDTH + 8; stripe += 4) {
    const colour = stripe % 8 === 0 ? colours.pot : colours.paper;
    fill(brush, colour, left - 4 + stripe, 4, Math.min(4, DOOR_WIDTH + 8 - stripe), 6);
  }
  fill(brush, colours.outline, left - 5, 10, DOOR_WIDTH + 10, 1);
}

function drawBush(brush: Brush, left: number): void {
  fill(brush, colours.outline, left + 2, 22, BUSH_WIDTH - 4, 10);
  fill(brush, colours.outline, left + 1, 24, BUSH_WIDTH - 2, 7);
  fill(brush, colours.leaf, left + 3, 23, BUSH_WIDTH - 6, 8);
  fill(brush, colours.leaf, left + 2, 25, BUSH_WIDTH - 4, 5);
  fill(brush, colours.leafLight, left + 5, 24, 4, 1);
  fill(brush, colours.leafLight, left + 4, 26, 2, 1);
  fill(brush, colours.leafDark, left + 9, 27, 3, 2);
  drawFramedBox(brush, colours.outline, colours.pot, left + 2, 30, BUSH_WIDTH - 4, LOBBY_HEIGHT - 30);
}

function drawWaterTank(brush: Brush, centre: number): void {
  for (const x of [-8, 6]) fill(brush, colours.metal, centre + x, 18, 2, 9);
  fill(brush, colours.metalDark, centre - 8, 22, 16, 1);
  drawFramedBox(brush, colours.outline, colours.wood, centre - 10, 6, 20, 14);
  for (let x = -7; x < 9; x += 4) fill(brush, colours.woodDark, centre + x, 7, 1, 12);
  fill(brush, colours.woodLight, centre - 9, 7, 2, 12);
  fill(brush, colours.metalDark, centre - 9, 10, 18, 1);
  fill(brush, colours.metalDark, centre - 9, 16, 18, 1);
  for (let step = 0; step < 5; step++) {
    fill(brush, colours.metal, centre - 11 + step * 2, 5 - step, 22 - step * 4, 1);
  }
}

function drawAntenna(brush: Brush, centre: number): void {
  fill(brush, colours.metalDark, centre, 3, 1, 24);
  fill(brush, colours.metalDark, centre - 6, 7, 13, 1);
  fill(brush, colours.metalDark, centre - 4, 12, 9, 1);
  for (const x of [-6, -2, 2, 6]) fill(brush, colours.metalDark, centre + x, 5, 1, 4);
  for (let step = 0; step < 6; step++) {
    fill(brush, colours.metal, centre - 1 - step, 20 + step, 1, 2);
    fill(brush, colours.metal, centre + 1 + step, 20 + step, 1, 2);
  }
  fill(brush, colours.leafLight, centre - 1, 1, 3, 2);
}

function drawAirUnit(brush: Brush, centre: number): void {
  drawFramedBox(brush, colours.outline, colours.metal, centre - 13, 15, 26, 12);
  fill(brush, colours.metalLight, centre - 12, 16, 24, 2);
  for (const left of [centre - 10, centre + 2]) {
    drawFramedBox(brush, colours.metalDark, colours.outline, left, 19, 8, 6);
    fill(brush, colours.metalLight, left + 1, 21, 6, 1);
    fill(brush, colours.metalLight, left + 3, 20, 1, 4);
  }
}

function drawRoofGarden(brush: Brush, centre: number): void {
  for (const [x, top, width] of [[-16, 14, 11], [-6, 8, 12], [5, 13, 11]] as const) {
    fill(brush, colours.outline, centre + x, top + 1, width, 22 - top);
    fill(brush, colours.outline, centre + x + 1, top, width - 2, 1);
    fill(brush, colours.leaf, centre + x + 1, top + 1, width - 2, 21 - top);
    fill(brush, colours.leafLight, centre + x + 2, top + 2, 4, 2);
    fill(brush, colours.leafDark, centre + x + width - 4, top + 6, 2, 3);
  }
  drawFramedBox(brush, colours.outline, colours.wood, centre - 18, 21, 36, 6);
  fill(brush, colours.woodLight, centre - 17, 22, 34, 1);
}

function drawSkylight(brush: Brush, centre: number): void {
  for (let step = 0; step < 9; step++) {
    const halfWidth = 7 + step;
    fill(brush, colours.outline, centre - halfWidth - 1, 17 + step, halfWidth * 2 + 2, 1);
    fill(brush, colours.waterLight, centre - halfWidth, 17 + step, halfWidth * 2, 1);
    fill(brush, colours.water, centre + 2, 17 + step, halfWidth - 2, 1);
  }
  fill(brush, colours.outline, centre - 8, 16, 16, 1);
  fill(brush, STONE.trim, centre - 1, 17, 2, 9);
  fill(brush, colours.outline, centre - 17, 26, 34, 1);
}

function drawFlag(brush: Brush, centre: number): void {
  fill(brush, colours.metalDark, centre - 8, 2, 1, 25);
  fill(brush, SIGNAL.attention, centre - 9, 1, 3, 2);
  drawFramedBox(brush, colours.outline, STONE.brick, centre - 7, 4, 17, 10);
  fill(brush, STONE.trim, centre - 6, 7, 15, 4);
  fill(brush, STONE.brickLight, centre - 6, 5, 15, 1);
}
