import type { RoomColours } from './colours.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';
import { FLOOR_TOP, ROOM_HEIGHT, type DecorKind, type RoomPlan } from './roomPlan.ts';

const PLANK_HEIGHT = 8;
const PLANK_LENGTH = 52;

const DECOR_ART: Record<
  DecorKind,
  (brush: Brush, left: number, colours: RoomColours) => void
> = {
  plant: drawPlant,
  bookshelf: drawBookshelf,
  sofa: drawSofa,
  coffeeCorner: drawCoffeeCorner,
  waterCooler: drawWaterCooler,
  cabinet: drawCabinet,
};

export function drawRoom(brush: Brush, plan: RoomPlan, colours: RoomColours): void {
  drawWall(brush, plan.width, colours);
  drawFloor(brush, plan.width, colours);
  for (const left of plan.windowLefts) drawWindow(brush, left, colours);
  for (const { kind, left } of plan.decor) DECOR_ART[kind](brush, left, colours);
}

function drawWall(brush: Brush, width: number, colours: RoomColours): void {
  fill(brush, colours.wall, 0, 0, width, FLOOR_TOP);
  for (let left = 0; left < width; left += 8) fill(brush, colours.wallStripe, left, 3, 4, 30);
  fill(brush, colours.wallTop, 0, 0, width, 3);
  fill(brush, colours.outline, 0, 3, width, 1);
  fill(brush, colours.rail, 0, 4, width, 1);
  fill(brush, colours.skirting, 0, FLOOR_TOP - 4, width, 3);
  fill(brush, colours.skirtingShade, 0, FLOOR_TOP - 1, width, 1);
}

function drawFloor(brush: Brush, width: number, colours: RoomColours): void {
  fill(brush, colours.floor, 0, FLOOR_TOP, width, ROOM_HEIGHT - FLOOR_TOP);
  fill(brush, colours.floorShade, 0, FLOOR_TOP, width, 1);
  for (let row = 0; FLOOR_TOP + row * PLANK_HEIGHT < ROOM_HEIGHT; row++) {
    const top = FLOOR_TOP + (row + 1) * PLANK_HEIGHT;
    const firstJoint = ((row * 31) % PLANK_LENGTH) - PLANK_LENGTH;
    for (let joint = firstJoint; joint < width; joint += PLANK_LENGTH) {
      fill(brush, colours.floorLight, joint + 8 + ((row * 7) % 9), top - 5, 14, 1);
      fill(brush, colours.floorLine, joint + 30, top - 3, 8, 1);
      fill(brush, colours.floorLine, joint, top - PLANK_HEIGHT, 1, PLANK_HEIGHT);
    }
    fill(brush, colours.floorLine, 0, top - 1, width, 1);
  }
}

function drawWindow(brush: Brush, left: number, colours: RoomColours): void {
  const width = 21;
  fill(brush, colours.skirtingShade, left, 8, width, 20);
  fill(brush, colours.windowFrame, left, 7, width, 20);
  fill(brush, colours.sky, left + 1, 8, width - 2, 17);
  fill(brush, colours.skyLow, left + 1, 17, width - 2, 8);
  fill(brush, colours.building, left + 2, 18, 4, 7);
  fill(brush, colours.building, left + 6, 20, 5, 5);
  fill(brush, colours.building, left + 13, 16, 4, 9);
  fill(brush, colours.building, left + 17, 21, 3, 4);
  for (const [x, y] of [[3, 20], [8, 22], [14, 18], [15, 21], [18, 23]] as const) {
    fill(brush, colours.buildingWindow, left + x, y);
  }
  fill(brush, colours.sun, left + 3, 11, 4, 2);
  fill(brush, colours.sun, left + 4, 10, 2, 4);
  fill(brush, colours.cloud, left + 12, 13, 7, 2);
  fill(brush, colours.cloud, left + 14, 12, 3, 1);
  for (const [x, y] of [[8, 10], [15, 10], [17, 13], [12, 12]] as const) {
    fill(brush, colours.star, left + x, y);
  }
  fill(brush, colours.windowFrame, left + 10, 8, 1, 17);
  fill(brush, colours.windowFrame, left - 1, 26, width + 2, 2);
  fill(brush, colours.skirtingShade, left - 1, 28, width + 2, 1);
}

function drawShadow(
  brush: Brush,
  left: number,
  top: number,
  width: number,
  colours: RoomColours,
): void {
  fill(brush, colours.floorShade, left, top, width, 2);
}

function drawPlant(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 3, 48, 12, colours);
  const leaves: [string, number, number, number, number][] = [
    [colours.outline, 2, 22, 14, 14],
    [colours.outline, 0, 25, 18, 7],
    [colours.outline, 5, 19, 8, 18],
    [colours.leaf, 3, 23, 12, 12],
    [colours.leaf, 1, 26, 16, 5],
    [colours.leaf, 6, 20, 6, 16],
    [colours.leafLight, 7, 21, 2, 6],
    [colours.leafLight, 3, 25, 3, 2],
    [colours.leafLight, 11, 24, 3, 2],
    [colours.leafLight, 2, 28, 4, 1],
    [colours.leafDark, 9, 26, 1, 10],
    [colours.leafDark, 5, 31, 3, 2],
    [colours.leafDark, 11, 30, 4, 2],
    [colours.leafDark, 13, 28, 3, 1],
  ];
  for (const [colour, x, y, width, height] of leaves) {
    fill(brush, colour, left + x, y, width, height);
  }
  drawFramedBox(brush, colours.outline, colours.pot, left + 4, 36, 10, 13);
  fill(brush, colours.potShade, left + 11, 37, 2, 11);
  fill(brush, colours.outline, left + 3, 35, 12, 4);
  fill(brush, colours.pot, left + 4, 36, 10, 2);
}

function drawBookshelf(brush: Brush, left: number, colours: RoomColours): void {
  const { pot, sofa, stoneLight, leafLight, stoneDark, paper } = colours;
  const bookColours = [pot, sofa, stoneLight, leafLight, stoneDark, paper];
  drawShadow(brush, left + 1, 47, 33, colours);
  drawFramedBox(brush, colours.outline, colours.wood, left, 9, 34, 39);
  fill(brush, colours.woodLight, left + 1, 10, 32, 2);
  for (const [shelfIndex, top] of [14, 25, 36].entries()) {
    fill(brush, colours.woodDeep, left + 3, top, 28, 9);
    let bookLeft = left + 4;
    for (let book = 0; bookLeft < left + 28; book++) {
      const variety = (book * 5 + shelfIndex * 7) % 11;
      const width = 2 + (variety % 2);
      const height = 5 + (variety % 3);
      if (variety !== 4) {
        const colour = bookColours[(book + shelfIndex * 2) % bookColours.length] ?? colours.paper;
        fill(brush, colour, bookLeft, top + 9 - height, width, height);
      }
      bookLeft += width + (variety % 4 === 0 ? 1 : 0);
    }
    fill(brush, colours.woodLight, left + 2, top + 9, 30, 1);
  }
}

function drawSofa(brush: Brush, left: number, colours: RoomColours): void {
  drawFramedBox(brush, colours.woodDark, colours.paper, left + 10, 8, 26, 17);
  fill(brush, colours.skyLow, left + 12, 10, 22, 8);
  fill(brush, colours.stoneLight, left + 26, 11, 4, 4);
  fill(brush, colours.leaf, left + 12, 16, 22, 5);
  fill(brush, colours.leafDark, left + 16, 14, 7, 7);
  fill(brush, colours.leafLight, left + 12, 21, 22, 2);
  drawShadow(brush, left + 2, 55, 44, colours);
  drawFramedBox(brush, colours.outline, colours.sofa, left + 3, 31, 40, 15);
  fill(brush, colours.sofaLight, left + 4, 32, 38, 2);
  fill(brush, colours.sofaShade, left + 22, 34, 1, 9);
  drawFramedBox(brush, colours.outline, colours.sofaLight, left + 5, 42, 18, 8);
  drawFramedBox(brush, colours.outline, colours.sofaLight, left + 23, 42, 18, 8);
  drawFramedBox(brush, colours.outline, colours.sofaShade, left + 4, 49, 38, 6);
  drawFramedBox(brush, colours.outline, colours.sofa, left, 37, 7, 18);
  drawFramedBox(brush, colours.outline, colours.sofa, left + 39, 37, 7, 18);
  fill(brush, colours.sofaLight, left + 1, 38, 5, 2);
  fill(brush, colours.sofaLight, left + 40, 38, 5, 2);
  drawFramedBox(brush, colours.outline, colours.stoneLight, left + 8, 36, 9, 8);
}

function drawCoffeeCorner(brush: Brush, left: number, colours: RoomColours): void {
  fill(brush, colours.woodDark, left + 3, 17, 24, 2);
  for (const [index, colour] of [
    colours.pot,
    colours.paper,
    colours.sofa,
    colours.stoneLight,
  ].entries()) {
    fill(brush, colours.outline, left + 4 + index * 6, 12, 5, 5);
    fill(brush, colour, left + 5 + index * 6, 13, 3, 4);
  }
  drawShadow(brush, left + 1, 51, 41, colours);
  drawFramedBox(brush, colours.outline, colours.wood, left, 38, 42, 14);
  fill(brush, colours.outline, left - 1, 33, 44, 7);
  fill(brush, colours.skirting, left, 34, 42, 4);
  fill(brush, colours.rail, left, 38, 42, 1);
  fill(brush, colours.woodDark, left + 14, 41, 1, 10);
  fill(brush, colours.woodDark, left + 28, 41, 1, 10);
  fill(brush, colours.woodLight, left + 11, 44, 1, 3);
  fill(brush, colours.woodLight, left + 25, 44, 1, 3);
  drawFramedBox(brush, colours.outline, colours.metalDark, left + 26, 20, 13, 16);
  fill(brush, colours.metalLight, left + 27, 21, 11, 3);
  fill(brush, colours.outline, left + 29, 27, 7, 7);
  fill(brush, colours.paper, left + 31, 31, 3, 3);
  fill(brush, colours.leafLight, left + 36, 25);
  drawFramedBox(brush, colours.outline, colours.paper, left + 4, 30, 6, 5);
  drawFramedBox(brush, colours.outline, colours.stoneLight, left + 13, 30, 6, 5);
}

function drawWaterCooler(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 49, 11, colours);
  drawFramedBox(brush, colours.outline, colours.water, left + 1, 17, 10, 13);
  fill(brush, colours.waterLight, left + 3, 19, 2, 8);
  fill(brush, colours.outline, left + 3, 16, 6, 1);
  drawFramedBox(brush, colours.outline, colours.skirting, left, 29, 12, 21);
  fill(brush, colours.metalLight, left + 9, 30, 2, 19);
  fill(brush, colours.metalDark, left + 3, 34, 6, 5);
  fill(brush, colours.leafLight, left + 4, 34, 1, 2);
  fill(brush, colours.sofa, left + 7, 34, 1, 2);
}

function drawCabinet(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 49, 19, colours);
  drawFramedBox(brush, colours.outline, colours.metal, left, 27, 20, 23);
  fill(brush, colours.metalLight, left + 1, 28, 18, 2);
  for (const top of [31, 37, 43]) {
    fill(brush, colours.metalDark, left + 2, top + 5, 16, 1);
    fill(brush, colours.metalLight, left + 8, top + 1, 4, 2);
  }
  drawFramedBox(brush, colours.outline, colours.woodLight, left + 3, 21, 10, 7);
  fill(brush, colours.paper, left + 5, 23, 5, 2);
}
