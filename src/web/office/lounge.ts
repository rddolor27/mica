export type DecorKind =
  | 'plant'
  | 'bookshelf'
  | 'sofa'
  | 'coffeeCorner'
  | 'waterCooler'
  | 'cabinet'
  | 'window'
  | 'wideWindow'
  | 'fishTank'
  | 'arcade'
  | 'serverRack'
  | 'greenWall';

export type Decor = { kind: DecorKind; left: number; top: number };

export type Pose = 'lookingAway' | 'drinking' | 'chatting' | 'napping';

export type Spot = {
  x: number;
  y: number;
  pose: Pose;
  facesLeft: boolean;
  partnerX: number | null;
};

type DecorSpot = { offset: number; y: number; pose: Pose };

const LOOKING_Y = 62;
const DRINKING_Y = 66;
const CHAT_Y = 77;
const CHAT_DISTANCE = 11;
const ROOM_PER_CHAT = 84;
const DECOR_GAP = 7;

export const DECOR_WIDTHS: Record<DecorKind, number> = {
  plant: 18,
  bookshelf: 34,
  sofa: 46,
  coffeeCorner: 42,
  waterCooler: 12,
  cabinet: 20,
  window: 23,
  wideWindow: 47,
  fishTank: 36,
  arcade: 20,
  serverRack: 20,
  greenWall: 34,
};

const DECOR_SPOTS: Partial<Record<DecorKind, DecorSpot[]>> = {
  bookshelf: [{ offset: 17, y: LOOKING_Y, pose: 'lookingAway' }],
  sofa: [{ offset: 14, y: 55, pose: 'napping' }],
  coffeeCorner: [
    { offset: 9, y: DRINKING_Y, pose: 'drinking' },
    { offset: 32, y: LOOKING_Y, pose: 'lookingAway' },
  ],
  waterCooler: [{ offset: 6, y: DRINKING_Y, pose: 'drinking' }],
  window: [{ offset: 11, y: LOOKING_Y - 8, pose: 'lookingAway' }],
  wideWindow: [
    { offset: 12, y: LOOKING_Y - 8, pose: 'lookingAway' },
    { offset: 34, y: LOOKING_Y - 8, pose: 'lookingAway' },
  ],
  fishTank: [{ offset: 18, y: LOOKING_Y, pose: 'lookingAway' }],
  arcade: [{ offset: 10, y: LOOKING_Y, pose: 'lookingAway' }],
};

export function arrangeDecor(kinds: DecorKind[], availableWidth: number): Decor[] {
  const placed: Decor[] = [];
  let left = 0;
  let hasPlacedOne = true;
  while (hasPlacedOne) {
    hasPlacedOne = false;
    for (const kind of kinds) {
      if (kind === placed.at(-1)?.kind || left + DECOR_WIDTHS[kind] > availableWidth) continue;
      placed.push({ kind, left, top: 0 });
      left += DECOR_WIDTHS[kind] + DECOR_GAP;
      hasPlacedOne = true;
    }
  }
  return placed;
}

export function placeFromLeft(decor: Decor[], leftEdge: number, top: number): Decor[] {
  return decor.map(({ kind, left }) => ({ kind, left: leftEdge + left, top }));
}

export function placeFromRight(decor: Decor[], rightEdge: number, top: number): Decor[] {
  return decor.map(({ kind, left }) => ({
    kind,
    left: rightEdge - left - DECOR_WIDTHS[kind],
    top,
  }));
}

export function listDecorSpots(decor: Decor[]): Spot[] {
  return decor.flatMap(({ kind, left, top }) =>
    (DECOR_SPOTS[kind] ?? []).map(({ offset, y, pose }) => ({
      x: left + offset,
      y: top + y,
      pose,
      facesLeft: false,
      partnerX: null,
    })),
  );
}

export function listChatSpots(top: number, left: number, width: number): Spot[] {
  const y = top + CHAT_Y;
  const chatCount = Math.max(1, Math.floor(width / ROOM_PER_CHAT));
  return Array.from({ length: chatCount }, (_, index) => {
    const middle = Math.round(left + (width * (index * 2 + 1)) / (chatCount * 2));
    const [first, second] = [middle - CHAT_DISTANCE, middle + CHAT_DISTANCE];
    return [
      { x: first, y, pose: 'chatting' as const, facesLeft: false, partnerX: second },
      { x: second, y, pose: 'chatting' as const, facesLeft: true, partnerX: first },
    ];
  }).flat();
}
