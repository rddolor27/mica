import { pick, turnIntoNumber } from './choices.ts';
import { ROOM_COLOURS, type RoomColours } from './colours.ts';
import type { DecorKind } from './lounge.ts';

export type FloorPattern = 'planks' | 'hexagons' | 'sheets' | 'carpet';
export type WallPattern = 'stripes' | 'bricks' | 'panels' | 'sheets';
export type RugShape = 'square' | 'hexagon' | 'cut';

export type Theme = {
  floorPattern: FloorPattern;
  wallPattern: WallPattern;
  rugShape: RugShape;
  colours: RoomColours;
  leftDecor: DecorKind[];
  rightDecor: DecorKind[];
  standingDecor: DecorKind[];
};

const CAFE: Theme = {
  floorPattern: 'planks',
  wallPattern: 'bricks',
  rugShape: 'hexagon',
  colours: ROOM_COLOURS,
  leftDecor: ['coffeeCorner', 'window', 'plant', 'bookshelf', 'fishTank'],
  rightDecor: ['window', 'sofa', 'waterCooler', 'arcade', 'plant'],
  standingDecor: ['plant', 'sofa', 'arcade', 'coffeeCorner'],
};

const LIBRARY: Theme = {
  floorPattern: 'carpet',
  wallPattern: 'panels',
  rugShape: 'square',
  colours: {
    ...ROOM_COLOURS,
    wall: '#1b2c26',
    wallStripe: '#17251f',
    rail: '#2b463c',
    skirting: '#35524a',
    floor: '#222b28',
    floorLight: '#27312e',
    floorLine: '#1d2523',
    rug: '#28453a',
    rugShade: '#1d352c',
  },
  leftDecor: ['bookshelf', 'wideWindow', 'plant', 'coffeeCorner'],
  rightDecor: ['sofa', 'bookshelf', 'plant', 'waterCooler', 'window'],
  standingDecor: ['bookshelf', 'plant', 'sofa', 'cabinet'],
};

const GARDEN: Theme = {
  floorPattern: 'sheets',
  wallPattern: 'stripes',
  rugShape: 'cut',
  colours: {
    ...ROOM_COLOURS,
    wall: '#232d2a',
    wallStripe: '#27332f',
    floor: '#1f2f28',
    floorLight: '#263a31',
    floorLine: '#18251f',
    floorShade: '#141e1a',
    rug: '#2d5243',
    rugShade: '#224034',
  },
  leftDecor: ['greenWall', 'coffeeCorner', 'plant', 'window'],
  rightDecor: ['wideWindow', 'plant', 'fishTank', 'waterCooler', 'greenWall'],
  standingDecor: ['plant', 'fishTank', 'sofa', 'greenWall'],
};

const WORKSHOP: Theme = {
  floorPattern: 'hexagons',
  wallPattern: 'sheets',
  rugShape: 'square',
  colours: {
    ...ROOM_COLOURS,
    wall: '#262f2c',
    wallStripe: '#2d3834',
    floor: '#2d3734',
    floorLight: '#333f3b',
    floorLine: '#242d2a',
    rug: '#1f3a2f',
    rugShade: '#183026',
  },
  leftDecor: ['arcade', 'coffeeCorner', 'serverRack', 'window'],
  rightDecor: ['window', 'serverRack', 'sofa', 'cabinet', 'plant'],
  standingDecor: ['serverRack', 'plant', 'sofa', 'arcade'],
};

const THEMES = [CAFE, GARDEN, WORKSHOP, LIBRARY];

export function chooseTheme(projectName: string, floorNumber: number): Theme {
  return pick(THEMES, turnIntoNumber(projectName) + floorNumber);
}
