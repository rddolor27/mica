import { SIGNAL, type RoomColours } from './colours.ts';
import type { Decor, DecorKind } from './lounge.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';

type DecorArt = (brush: Brush, left: number, colours: RoomColours) => void;

const DECOR_ART: Record<DecorKind, DecorArt> = {
  plant: drawPlant,
  bookshelf: drawBookshelf,
  sofa: drawSofa,
  coffeeCorner: drawCoffeeCorner,
  waterCooler: drawWaterCooler,
  cabinet: drawCabinet,
  window: (brush, left, colours) => drawWindow(brush, left + 1, colours),
  wideWindow: drawWideWindow,
  fishTank: drawFishTank,
  arcade: drawArcade,
  serverRack: drawServerRack,
  greenWall: drawGreenWall,
};

const HUNG_ABOVE: Partial<Record<DecorKind, DecorArt>> = {
  sofa: drawPainting,
  coffeeCorner: drawCupShelf,
};

export function drawDecor(brush: Brush, { kind, left, top }: Decor, colours: RoomColours): void {
  const isAtWall = top === 0;
  if (isAtWall) HUNG_ABOVE[kind]?.(brush, left, colours);
  brush.save();
  brush.translate(0, top);
  DECOR_ART[kind](brush, left, colours);
  brush.restore();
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

function drawWideWindow(brush: Brush, left: number, colours: RoomColours): void {
  drawWindow(brush, left + 1, colours);
  drawWindow(brush, left + 25, colours);
  fill(brush, colours.windowFrame, left + 21, 7, 5, 20);
  fill(brush, colours.skirtingShade, left + 23, 8, 1, 18);
}

function drawFishTank(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 49, 35, colours);
  drawFramedBox(brush, colours.outline, colours.wood, left, 34, 36, 16);
  fill(brush, colours.woodLight, left + 1, 35, 34, 1);
  fill(brush, colours.woodDeep, left + 17, 37, 1, 12);
  drawFramedBox(brush, colours.outline, '#123a2d', left + 1, 13, 34, 22);
  fill(brush, '#1b5441', left + 2, 14, 32, 6);
  fill(brush, colours.waterLight, left + 2, 14, 32, 1);
  fill(brush, colours.stoneDark, left + 2, 32, 32, 2);
  for (const [x, top] of [[5, 22], [8, 25], [27, 20], [30, 24]] as const) {
    fill(brush, colours.leaf, left + x, top, 1, 32 - top);
    fill(brush, colours.leafLight, left + x - 1, top + 3, 1, 3);
  }
  for (const [x, top, colour] of [
    [12, 19, SIGNAL.attention],
    [20, 25, colours.paper],
    [22, 17, colours.waterLight],
  ] as const) {
    fill(brush, colour, left + x, top, 4, 2);
    fill(brush, colour, left + x + 5, top - 1, 1, 4);
    fill(brush, colours.outline, left + x + 1, top);
  }
  for (const [x, y] of [[16, 22], [17, 18], [25, 28]] as const) {
    fill(brush, colours.waterLight, left + x, y);
  }
  fill(brush, colours.metalDark, left, 11, 36, 3);
  fill(brush, SIGNAL.attention, left + 6, 13, 24, 1);
}

function drawArcade(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 50, 19, colours);
  drawFramedBox(brush, colours.outline, colours.woodDark, left, 11, 20, 40);
  fill(brush, colours.wood, left + 1, 12, 2, 38);
  drawFramedBox(brush, colours.outline, SIGNAL.goodShade, left + 2, 12, 16, 6);
  for (const x of [5, 8, 11, 14]) fill(brush, SIGNAL.attention, left + x, 14, 2, 2);
  drawFramedBox(brush, colours.outline, colours.screenOn, left + 3, 19, 14, 11);
  for (const [x, y] of [[6, 21], [9, 21], [12, 21], [6, 23], [12, 23]] as const) {
    fill(brush, SIGNAL.screenText, left + x, y, 2, 1);
  }
  fill(brush, SIGNAL.attention, left + 9, 27, 2, 1);
  drawFramedBox(brush, colours.outline, colours.metal, left + 1, 31, 18, 6);
  fill(brush, SIGNAL.light, left + 5, 32, 1, 3);
  fill(brush, SIGNAL.attention, left + 11, 33, 2, 2);
  fill(brush, colours.paper, left + 14, 33, 2, 2);
  drawFramedBox(brush, colours.woodDeep, colours.outline, left + 6, 40, 8, 6);
}

function drawServerRack(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 50, 19, colours);
  drawFramedBox(brush, colours.outline, colours.metalDark, left, 12, 20, 39);
  fill(brush, colours.metal, left + 1, 13, 18, 1);
  for (let unit = 0; unit < 6; unit++) {
    const top = 16 + unit * 5;
    drawFramedBox(brush, colours.outline, colours.woodDeep, left + 2, top, 16, 5);
    fill(brush, unit % 3 === 1 ? SIGNAL.good : SIGNAL.attention, left + 4, top + 2, 2, 1);
    fill(brush, colours.metal, left + 8 + (unit % 2), top + 2, 7, 1);
  }
  fill(brush, colours.outline, left + 2, 47, 16, 2);
}

function drawGreenWall(brush: Brush, left: number, colours: RoomColours): void {
  drawShadow(brush, left + 1, 49, 33, colours);
  drawFramedBox(brush, colours.outline, colours.leafDark, left, 8, 34, 34);
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const variety = (row * 5 + column * 3 + row * column) % 4;
      const colour = [colours.leaf, colours.leafLight, colours.leafDark, colours.leaf][variety];
      fill(brush, colour ?? colours.leaf, left + 1 + column * 4, 9 + row * 4, 3, 2 + (variety % 2));
    }
  }
  drawFramedBox(brush, colours.outline, colours.pot, left - 1, 41, 36, 9);
  fill(brush, colours.stoneDark, left, 42, 34, 2);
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

function drawPainting(brush: Brush, left: number, colours: RoomColours): void {
  drawFramedBox(brush, colours.woodDark, colours.paper, left + 10, 8, 26, 17);
  fill(brush, colours.skyLow, left + 12, 10, 22, 8);
  fill(brush, colours.stoneLight, left + 26, 11, 4, 4);
  fill(brush, colours.leaf, left + 12, 16, 22, 5);
  fill(brush, colours.leafDark, left + 16, 14, 7, 7);
  fill(brush, colours.leafLight, left + 12, 21, 22, 2);
}

function drawSofa(brush: Brush, left: number, colours: RoomColours): void {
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

function drawCupShelf(brush: Brush, left: number, colours: RoomColours): void {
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
}

function drawCoffeeCorner(brush: Brush, left: number, colours: RoomColours): void {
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
