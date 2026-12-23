import type { AgentId } from '../../shared/agents.ts';

export const ROOM_HEIGHT = 88;
export const FLOOR_TOP = 36;

export const MIN_BAY_WIDTH = 66;
const MAX_BAY_WIDTH = 124;
const MIN_DECORATED_BAY_WIDTH = 76;
const WINDOW_OFFSET = 12;
const DECOR_GAP = 8;
const ROOM_MARGIN = 5;

export type DecorKind = 'plant' | 'bookshelf' | 'sofa' | 'coffeeCorner' | 'waterCooler' | 'cabinet';

const DECOR_WIDTHS: Record<DecorKind, number> = {
  plant: 18,
  bookshelf: 34,
  sofa: 46,
  coffeeCorner: 42,
  waterCooler: 12,
  cabinet: 20,
};

const LEFT_DECOR: DecorKind[] = ['plant', 'bookshelf', 'sofa', 'waterCooler', 'cabinet'];
const RIGHT_DECOR: DecorKind[] = ['plant', 'coffeeCorner', 'cabinet', 'bookshelf', 'waterCooler'];
const PARTITION_DECOR: DecorKind[] = ['plant', 'waterCooler'];

export type Decor = { kind: DecorKind; left: number };

export type RoomPlan = {
  width: number;
  bayWidth: number;
  seatCentres: Map<AgentId, number>;
  windowLefts: number[];
  decor: Decor[];
};

export function orderSeats(agentIds: AgentId[], middleId: AgentId): AgentId[] {
  const others = agentIds.filter((id) => id !== middleId);
  return others.toSpliced(Math.floor(others.length / 2), 0, middleId);
}

export function planRoom(width: number, seatIds: AgentId[]): RoomPlan {
  const middle = Math.floor(width / 2);
  const roomPerBay = Math.floor(width / seatIds.length);
  const bayWidth = Math.max(MIN_BAY_WIDTH, Math.min(MAX_BAY_WIDTH, roomPerBay));
  const firstCentre = middle - Math.floor((bayWidth * (seatIds.length - 1)) / 2);
  const desksLeft = firstCentre - Math.floor(bayWidth / 2);
  const desksRight = desksLeft + bayWidth * seatIds.length;
  const decoratedSeats = bayWidth < MIN_DECORATED_BAY_WIDTH ? [] : seatIds;
  return {
    width,
    bayWidth,
    seatCentres: new Map(seatIds.map((id, index) => [id, firstCentre + index * bayWidth])),
    windowLefts: decoratedSeats.map((_, index) => firstCentre + index * bayWidth + WINDOW_OFFSET),
    decor: [
      ...decoratedSeats.slice(1).map((_, index) => {
        const kind = PARTITION_DECOR[index % PARTITION_DECOR.length] ?? 'plant';
        const partition = desksLeft + (index + 1) * bayWidth;
        return { kind, left: partition - DECOR_WIDTHS[kind] / 2 };
      }),
      ...arrangeDecor(LEFT_DECOR, desksLeft - ROOM_MARGIN).map(({ kind, left }) => ({
        kind,
        left: desksLeft - left - DECOR_WIDTHS[kind],
      })),
      ...arrangeDecor(RIGHT_DECOR, width - desksRight - ROOM_MARGIN).map(({ kind, left }) => ({
        kind,
        left: desksRight + left,
      })),
    ],
  };
}

function arrangeDecor(kinds: DecorKind[], availableWidth: number): Decor[] {
  const placed: Decor[] = [];
  let left = 0;
  let hasPlacedOne = true;
  while (hasPlacedOne) {
    hasPlacedOne = false;
    for (const kind of kinds) {
      if (kind === placed.at(-1)?.kind || left + DECOR_WIDTHS[kind] > availableWidth) continue;
      placed.push({ kind, left });
      left += DECOR_WIDTHS[kind] + DECOR_GAP;
      hasPlacedOne = true;
    }
  }
  return placed;
}
