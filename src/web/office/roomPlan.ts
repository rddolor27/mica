import type { AgentId } from '../../shared/agents.ts';
import {
  arrangeDecor,
  type Decor,
  type DecorKind,
  DECOR_WIDTHS,
  listChatSpots,
  listDecorSpots,
  placeFromLeft,
  placeFromRight,
  type Spot,
} from './lounge.ts';
import type { Lanes } from './routes.ts';
import { BOARD_WIDTH } from './taskBoard.ts';
import type { Theme } from './themes.ts';

export const WALL_BOTTOM = 36;
export const BAY_WIDTH = 78;
export const LABEL_TOP = 87;

const LABEL_HEIGHT = 30;
const LOUNGE_HEIGHT = 38;
const ROW_HEIGHT = 98;
const LOUNGE_GAP = 10;
const ROWS_BETWEEN_LOUNGES = 2;
const AISLE = 54;
const CORRIDOR_WIDTH = 18;
const WALL_MARGIN = 5;
const BOARD_MARGIN = 7;
const DECOR_BOTTOM_IN_ROW = 82;
const DECOR_BOTTOM = 50;
const SPOTS_AT_BOARD = [14, BOARD_WIDTH - 14];
const LOOKING_AT_BOARD_Y = 58;

const COLUMNS_FOR_AGENTS = [
  { most: 6, columns: 3 },
  { most: 12, columns: 4 },
  { most: 20, columns: 5 },
];
const MOST_COLUMNS = 6;

export type Seat = { centre: number; rowTop: number; aisle: number };

export type RoomPlan = {
  width: number;
  height: number;
  seats: Map<AgentId, Seat>;
  boardLeft: number;
  wallDecor: Decor[];
  standingDecor: Decor[];
  spots: Spot[];
  lanes: Lanes;
};

export function chooseColumns(agentCount: number): number {
  return COLUMNS_FOR_AGENTS.find(({ most }) => agentCount <= most)?.columns ?? MOST_COLUMNS;
}

export function measureRoomWidth(columns: number): number {
  return columns * BAY_WIDTH + CORRIDOR_WIDTH * 2;
}

export function planRoom(
  agentIds: AgentId[],
  middleId: AgentId,
  columns: number,
  theme: Theme,
): RoomPlan {
  const width = measureRoomWidth(columns);
  const middle = width / 2;
  const rows = fillRows(agentIds, middleId, columns);
  const boardLeft = middle - BOARD_WIDTH / 2;
  const sideWidth = boardLeft - BOARD_MARGIN - WALL_MARGIN;
  const boardRight = boardLeft + BOARD_WIDTH + BOARD_MARGIN;
  const loungeTops = rows
    .map((_, rowIndex) => rowIndex)
    .filter((rowIndex) => rowIndex > 0 && rowIndex % ROWS_BETWEEN_LOUNGES === 0)
    .map((rowIndex) => findRowTop(rowIndex) - LOUNGE_HEIGHT);
  const loungeDecor = loungeTops.flatMap(placeLoungeDecor);
  const wallDecor = [
    ...placeFromRight(arrangeDecor(theme.leftDecor, sideWidth), boardLeft - BOARD_MARGIN, 0),
    ...placeFromLeft(arrangeDecor(theme.rightDecor, sideWidth), boardRight, 0),
  ];
  return {
    width,
    height: findRowTop(rows.length - 1) + LABEL_TOP + LABEL_HEIGHT,
    seats: new Map(rows.flatMap(placeSeats)),
    boardLeft,
    wallDecor,
    standingDecor: [
      ...loungeDecor,
      ...rows.flatMap((row, rowIndex) => placeRowDecor(row.length, rowIndex)),
    ],
    spots: [
      ...listDecorSpots([...wallDecor, ...loungeDecor]),
      ...SPOTS_AT_BOARD.map((offset) => ({
        x: boardLeft + offset,
        y: LOOKING_AT_BOARD_Y,
        pose: 'lookingAway' as const,
        facesLeft: false,
        partnerX: null,
      })),
      ...[0, ...loungeTops].flatMap((top) =>
        listChatSpots(top, CORRIDOR_WIDTH, width - CORRIDOR_WIDTH * 2),
      ),
    ],
    lanes: {
      aisles: rows.map((_, rowIndex) => findRowTop(rowIndex) + AISLE),
      corridors: [CORRIDOR_WIDTH / 2, width - CORRIDOR_WIDTH / 2],
    },
  };

  function placeSeats(row: AgentId[], rowIndex: number): [AgentId, Seat][] {
    const rowTop = findRowTop(rowIndex);
    return row.map((id, index) => {
      const centre = middle + Math.round((index - (row.length - 1) / 2) * BAY_WIDTH);
      return [id, { centre, rowTop, aisle: rowTop + AISLE }];
    });
  }

  function placeLoungeDecor(top: number, loungeIndex: number): Decor[] {
    const loungeWidth = width - CORRIDOR_WIDTH * 2;
    const decor = arrangeDecor(startAt(theme.standingDecor, loungeIndex), loungeWidth);
    const last = decor.at(-1);
    const usedWidth = last ? last.left + DECOR_WIDTHS[last.kind] : 0;
    return placeFromLeft(decor, Math.round(middle - usedWidth / 2), top);
  }

  function placeRowDecor(seatCount: number, rowIndex: number): Decor[] {
    const freeWidth = middle - CORRIDOR_WIDTH - (seatCount * BAY_WIDTH) / 2;
    const top = findRowTop(rowIndex) + DECOR_BOTTOM_IN_ROW - DECOR_BOTTOM;
    const leftDecor = arrangeDecor(startAt(theme.standingDecor, rowIndex), freeWidth);
    const rightDecor = arrangeDecor(startAt(theme.standingDecor, rowIndex + 1), freeWidth);
    return [
      ...placeFromLeft(leftDecor, CORRIDOR_WIDTH, top),
      ...placeFromRight(rightDecor, width - CORRIDOR_WIDTH, top),
    ];
  }
}

function startAt(kinds: DecorKind[], index: number): DecorKind[] {
  const first = index % kinds.length;
  return [...kinds.slice(first), ...kinds.slice(0, first)];
}

function findRowTop(rowIndex: number): number {
  const loungeCount = Math.floor(rowIndex / ROWS_BETWEEN_LOUNGES);
  return LOUNGE_HEIGHT + rowIndex * ROW_HEIGHT + loungeCount * (LOUNGE_HEIGHT + LOUNGE_GAP);
}

function fillRows(agentIds: AgentId[], middleId: AgentId, columns: number): AgentId[][] {
  const rowCount = Math.ceil(agentIds.length / columns);
  const others = agentIds.filter((id) => id !== middleId);
  const rows: AgentId[][] = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
    const agentsLeft = others.length + (rowIndex === 0 ? 1 : 0);
    const seatCount = Math.ceil(agentsLeft / (rowCount - rowIndex));
    const isFirstRow = rowIndex === 0;
    const row = others.splice(0, isFirstRow ? seatCount - 1 : seatCount);
    rows.push(isFirstRow ? row.toSpliced(Math.floor(row.length / 2), 0, middleId) : row);
  }
  return rows;
}
