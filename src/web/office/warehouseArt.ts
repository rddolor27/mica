import { STONE } from './buildingLooks.ts';
import { ROOM_COLOURS as colours, SIGNAL } from './colours.ts';
import { drawFan } from './dataCenterArt.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';

export const WAREHOUSE_WIDTH = 80;
export const WAREHOUSE_HEIGHT = 54;

const ROOF_TOP = 14;
const WALL_TOP = 20;
const GATE_WIDTH = 32;
const GATE_TOP = 29;
const LAMP_STEP = 6;

export function drawWarehouse(brush: Brush, isBusy: boolean): void {
  drawRoofUnits(brush);
  drawRoofEdge(brush);
  drawMetalWall(brush);
  drawLampRow(brush, isBusy);
  drawGate(brush, (WAREHOUSE_WIDTH - GATE_WIDTH) / 2, isBusy);
  drawSideDoor(brush, 8);
  drawAirVent(brush, WAREHOUSE_WIDTH - 20);
  fill(brush, STONE.trimShade, 0, WAREHOUSE_HEIGHT - 2, WAREHOUSE_WIDTH, 2);
}

function drawRoofUnits(brush: Brush): void {
  for (const left of [5, 32, 59]) {
    drawFramedBox(brush, colours.outline, colours.metalDark, left, 1, 16, 14);
    fill(brush, colours.metal, left + 1, 2, 14, 1);
    drawFan(brush, left + 3, 4);
  }
  for (const left of [21, 48]) {
    fill(brush, colours.outline, left, 8, 11, 4);
    fill(brush, colours.metal, left, 9, 11, 2);
  }
}

function drawRoofEdge(brush: Brush): void {
  fill(brush, colours.outline, 0, ROOF_TOP, WAREHOUSE_WIDTH, WALL_TOP - ROOF_TOP);
  fill(brush, STONE.trim, 1, ROOF_TOP + 1, WAREHOUSE_WIDTH - 2, 3);
  fill(brush, STONE.trimShade, 1, ROOF_TOP + 4, WAREHOUSE_WIDTH - 2, 2);
}

function drawMetalWall(brush: Brush): void {
  fill(brush, colours.outline, 0, WALL_TOP, WAREHOUSE_WIDTH, WAREHOUSE_HEIGHT - WALL_TOP);
  for (let left = 1; left < WAREHOUSE_WIDTH - 1; left += 3) {
    const width = Math.min(3, WAREHOUSE_WIDTH - 1 - left);
    fill(brush, STONE.brick, left, WALL_TOP, width, WAREHOUSE_HEIGHT - WALL_TOP);
    fill(brush, STONE.brickShade, left, WALL_TOP, 1, WAREHOUSE_HEIGHT - WALL_TOP);
  }
}

function drawLampRow(brush: Brush, isBusy: boolean): void {
  fill(brush, colours.outline, 3, WALL_TOP + 2, WAREHOUSE_WIDTH - 6, 4);
  for (let left = 5; left < WAREHOUSE_WIDTH - 6; left += LAMP_STEP) {
    fill(brush, isBusy ? SIGNAL.attention : colours.metalDark, left, WALL_TOP + 3, 4, 2);
  }
}

function drawGate(brush: Brush, left: number, isBusy: boolean): void {
  const height = WAREHOUSE_HEIGHT - GATE_TOP - 2;
  drawFramedBox(brush, colours.outline, STONE.trim, left, GATE_TOP, GATE_WIDTH, height + 1);
  fill(brush, colours.metalDark, left + 3, GATE_TOP + 3, GATE_WIDTH - 6, height - 2);
  for (let top = GATE_TOP + 3; top < GATE_TOP + height; top += 3) {
    fill(brush, colours.metal, left + 3, top, GATE_WIDTH - 6, 1);
  }
  for (const lampLeft of [left + 1, left + GATE_WIDTH - 2]) {
    fill(brush, isBusy ? SIGNAL.attention : colours.metalDark, lampLeft, GATE_TOP + 5, 1, 4);
  }
}

function drawSideDoor(brush: Brush, left: number): void {
  drawFramedBox(brush, colours.outline, colours.woodDark, left, 36, 10, WAREHOUSE_HEIGHT - 37);
  fill(brush, colours.skyLow, left + 2, 38, 6, 4);
  fill(brush, colours.metalLight, left + 7, 45, 1, 2);
}

function drawAirVent(brush: Brush, left: number): void {
  drawFramedBox(brush, colours.outline, colours.metalDark, left, 32, 13, 12);
  for (let top = 34; top < 43; top += 2) fill(brush, colours.outline, left + 2, top, 9, 1);
}
