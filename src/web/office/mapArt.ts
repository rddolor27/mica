import type { Urgency } from '../stages.ts';
import { STONE, type RoofItem } from './buildingLooks.ts';
import { ROOM_COLOURS, SIGNAL } from './colours.ts';
import { LOBBY_HEIGHT, ROOF_HEIGHT, drawLobby, drawRoof } from './exteriorArt.ts';
import { drawFramedBox, fill, type Brush } from './pixels.ts';

export const MAP_BUILDING_WIDTH = 72;

const TALLEST_FLOOR = 13;
const LOWEST_FLOOR = 5;
const ROOM_FOR_FLOORS = 104;
const WINDOW_COUNT = 5;
const WINDOW_WIDTH = 8;
const WINDOW_STEP = 13;
const FIRST_WINDOW_LEFT = 6;

const WINDOW_COLOURS: Record<Urgency, { glass: string; shine: string }> = {
  needsOwner: { glass: '#a9f5cd', shine: '#ffffff' },
  problem: { glass: SIGNAL.problem, shine: '#ffc2c8' },
  working: { glass: '#2fae74', shine: '#7deeb6' },
  quiet: { glass: '#151b19', shine: '#202826' },
};

export function measureMapBuilding(floorCount: number): number {
  return ROOF_HEIGHT + LOBBY_HEIGHT + floorCount * chooseFloorHeight(floorCount);
}

export function drawMapBuilding(brush: Brush, floors: Urgency[], roofItems: RoofItem[]): void {
  const floorHeight = chooseFloorHeight(floors.length);
  drawRoof(brush, MAP_BUILDING_WIDTH, roofItems);
  for (const [index, urgency] of floors.toReversed().entries()) {
    drawMapFloor(brush, ROOF_HEIGHT + index * floorHeight, floorHeight, urgency);
  }
  brush.save();
  brush.translate(0, ROOF_HEIGHT + floors.length * floorHeight);
  drawLobby(brush, MAP_BUILDING_WIDTH);
  brush.restore();
}

function chooseFloorHeight(floorCount: number): number {
  const evenHeight = Math.floor(ROOM_FOR_FLOORS / Math.max(1, floorCount));
  return Math.min(TALLEST_FLOOR, Math.max(LOWEST_FLOOR, evenHeight));
}

function drawMapFloor(brush: Brush, top: number, height: number, urgency: Urgency): void {
  const { glass, shine } = WINDOW_COLOURS[urgency];
  fill(brush, ROOM_COLOURS.outline, 0, top, MAP_BUILDING_WIDTH, height);
  fill(brush, STONE.brick, 1, top, MAP_BUILDING_WIDTH - 2, height);
  fill(brush, STONE.brickShade, 1, top + height - 1, MAP_BUILDING_WIDTH - 2, 1);
  for (let index = 0; index < WINDOW_COUNT; index++) {
    const left = FIRST_WINDOW_LEFT + index * WINDOW_STEP;
    drawFramedBox(brush, ROOM_COLOURS.outline, glass, left, top + 1, WINDOW_WIDTH, height - 3);
    if (height > LOWEST_FLOOR + 2) fill(brush, shine, left + 1, top + 2, 2, height - 6);
  }
}
