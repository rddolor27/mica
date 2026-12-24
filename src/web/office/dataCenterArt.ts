import { ROOM_COLOURS as colours, SIGNAL } from './colours.ts';
import type { ModelStock } from './dataCenterStock.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';

const LINE_HEIGHT = 66;
const SIDE_MARGIN = 5;
const RACK_STEP = 18;
const RACK_WIDTH = 17;
const RACK_TOP = 11;
const RACK_HEIGHT = 47;
const SERVERS_PER_RACK = 10;
const SERVER_STEP = 4;
const SERVER_WIDTH = 13;
const FLOOR_TOP = 52;
const WALL_PANEL_WIDTH = 24;
const COOLER_WIDTH = 28;
const EMPTY_SLOT = '#0c1210';

const SERVER_COLOURS = {
  today: { face: '#2aa56c', edge: SIGNAL.attention, vent: '#1a6d47' },
  older: { face: '#25463b', edge: '#31604f', vent: '#172c25' },
};

const LAMP_COLOURS = { lit: '#eafff4', dark: '#0b1c15', resting: '#58b98a' };

export type LightPattern = number | 'steady';

export type HallSize = { width: number; height: number; racksPerLine: number };

export function measureHall(width: number, serverCount: number): HallSize {
  const racksPerLine = Math.max(1, Math.floor((width - SIDE_MARGIN * 2) / RACK_STEP));
  const lineCount = Math.ceil(countRacks(serverCount) / racksPerLine);
  return { width, height: lineCount * LINE_HEIGHT, racksPerLine };
}

export function drawHall(
  brush: Brush,
  { width, height, racksPerLine }: HallSize,
  stock: ModelStock,
  lights: LightPattern,
): void {
  const rackCount = countRacks(stock.serverCount);
  for (let line = 0; line * LINE_HEIGHT < height; line++) {
    brush.save();
    brush.translate(0, line * LINE_HEIGHT);
    drawHallWall(brush, width, stock.isBusy);
    drawHallFloor(brush, width);
    const firstRack = line * racksPerLine;
    const racksInLine = Math.min(racksPerLine, rackCount - firstRack);
    for (let place = 0; place < racksInLine; place++) {
      drawRack(brush, findRackLeft(place), firstRack + place, stock, lights);
    }
    const coolerLeft = width - SIDE_MARGIN - COOLER_WIDTH;
    if (findRackLeft(racksInLine) <= coolerLeft) drawCooler(brush, coolerLeft);
    for (let place = racksInLine; findRackLeft(place + 1) <= coolerLeft; place++) {
      drawFreePlace(brush, findRackLeft(place));
    }
    brush.restore();
  }
}

function countRacks(serverCount: number): number {
  return Math.max(1, Math.ceil(serverCount / SERVERS_PER_RACK));
}

function findRackLeft(place: number): number {
  return SIDE_MARGIN + place * RACK_STEP;
}

function drawHallWall(brush: Brush, width: number, isBusy: boolean): void {
  fill(brush, colours.wall, 0, 0, width, FLOOR_TOP);
  for (let left = 0; left < width; left += WALL_PANEL_WIDTH) {
    fill(brush, colours.wallStripe, left, 0, 1, FLOOR_TOP);
    fill(brush, colours.rail, left + 1, 0, 1, FLOOR_TOP);
  }
  fill(brush, colours.outline, 0, 0, width, 1);
  fill(brush, colours.metalDark, 0, 3, width, 3);
  fill(brush, colours.metal, 0, 3, width, 1);
  fill(brush, colours.wallTop, 0, 6, width, 1);
  for (let left = WALL_PANEL_WIDTH / 2; left < width - 6; left += WALL_PANEL_WIDTH * 2) {
    fill(brush, colours.outline, left, 6, 7, 3);
    fill(brush, isBusy ? SIGNAL.attention : colours.metalDark, left + 1, 6, 5, 2);
  }
  fill(brush, colours.skirtingShade, 0, FLOOR_TOP - 1, width, 1);
}

function drawHallFloor(brush: Brush, width: number): void {
  fill(brush, colours.floor, 0, FLOOR_TOP, width, LINE_HEIGHT - FLOOR_TOP);
  for (let left = 0; left < width; left += RACK_STEP / 2) {
    fill(brush, colours.floorLine, left, FLOOR_TOP, 1, LINE_HEIGHT - FLOOR_TOP);
  }
  fill(brush, colours.floorLine, 0, FLOOR_TOP + 7, width, 1);
  fill(brush, colours.floorShade, 0, LINE_HEIGHT - 1, width, 1);
}

function drawFreePlace(brush: Brush, left: number): void {
  const bottom = RACK_TOP + RACK_HEIGHT;
  fill(brush, colours.wood, left + 2, bottom, RACK_WIDTH - 4, 1);
  for (const edgeLeft of [left + 2, left + RACK_WIDTH - 3]) {
    fill(brush, colours.wood, edgeLeft, bottom - 2, 1, 2);
  }
}

function drawRack(
  brush: Brush,
  left: number,
  rackIndex: number,
  stock: ModelStock,
  lights: LightPattern,
): void {
  fill(brush, colours.floorShade, left + 1, RACK_TOP + RACK_HEIGHT, RACK_WIDTH, 2);
  drawFramedBox(brush, colours.outline, colours.woodDeep, left, RACK_TOP, RACK_WIDTH, RACK_HEIGHT);
  fill(brush, colours.metalDark, left + 1, RACK_TOP + 1, RACK_WIDTH - 2, 1);
  for (let slot = 0; slot < SERVERS_PER_RACK; slot++) {
    const top = RACK_TOP + RACK_HEIGHT - 3 - (slot + 1) * SERVER_STEP;
    const serverIndex = rackIndex * SERVERS_PER_RACK + slot;
    if (serverIndex < stock.serverCount) {
      const isFromToday = serverIndex >= stock.serverCount - stock.todayServerCount;
      drawServer(brush, left + 2, top, isFromToday ? 'today' : 'older');
      drawLamps(brush, left + 2, top, stock.isBusy ? lights : null, serverIndex);
    } else {
      fill(brush, EMPTY_SLOT, left + 2, top, SERVER_WIDTH, SERVER_STEP - 1);
    }
  }
}

function drawServer(brush: Brush, left: number, top: number, age: 'today' | 'older'): void {
  const { face, edge, vent } = SERVER_COLOURS[age];
  fill(brush, face, left, top, SERVER_WIDTH, SERVER_STEP - 1);
  fill(brush, edge, left, top, SERVER_WIDTH, 1);
  for (let hole = 1; hole < 7; hole += 2) fill(brush, vent, left + hole, top + 1, 1, 1);
}

function drawLamps(
  brush: Brush,
  left: number,
  top: number,
  lights: LightPattern | null,
  serverIndex: number,
): void {
  for (const lamp of [0, 1]) {
    fill(brush, chooseLampColour(lights, serverIndex * 2 + lamp), left + 9 + lamp * 2, top + 1, 1, 1);
  }
}

function chooseLampColour(lights: LightPattern | null, lampIndex: number): string {
  if (lights === null) return LAMP_COLOURS.resting;
  if (lights === 'steady') return LAMP_COLOURS.lit;
  return (lampIndex * 7 + lights * 3) % 5 < 2 ? LAMP_COLOURS.lit : LAMP_COLOURS.dark;
}

function drawCooler(brush: Brush, left: number): void {
  const top = RACK_TOP + 8;
  const height = RACK_HEIGHT - 8;
  fill(brush, colours.metalDark, left + 5, 6, 4, top - 6);
  fill(brush, colours.metalDark, left + COOLER_WIDTH - 9, 6, 4, top - 6);
  drawFramedBox(brush, colours.outline, colours.wood, left, top, COOLER_WIDTH, height);
  fill(brush, colours.woodLight, left + 1, top + 1, COOLER_WIDTH - 2, 1);
  for (const fanLeft of [left + 3, left + 15]) drawFan(brush, fanLeft, top + 4);
  for (let slat = 0; slat < 7; slat++) {
    fill(brush, colours.woodDark, left + 3, top + 18 + slat * 3, COOLER_WIDTH - 6, 1);
  }
}

export function drawFan(brush: Brush, left: number, top: number): void {
  drawFramedBox(brush, colours.woodDark, colours.outline, left, top, 10, 10);
  for (const bladeLeft of [left + 2, left + 6]) {
    for (const bladeTop of [top + 2, top + 6]) fill(brush, colours.metal, bladeLeft, bladeTop, 2, 2);
  }
  fill(brush, colours.metalLight, left + 4, top + 4, 2, 2);
}
