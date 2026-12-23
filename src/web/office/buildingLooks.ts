export type RoofItem = 'waterTank' | 'antenna' | 'airUnit' | 'garden' | 'skylight' | 'flag';

export type BuildingLook = {
  brick: string;
  brickShade: string;
  brickLight: string;
  trim: string;
  trimShade: string;
  roofItems: RoofItem[];
};

const WALL_COLOURS: { brick: string; trim: string }[] = [
  { brick: '#b9654c', trim: '#f0dcc0' },
  { brick: '#5f86a6', trim: '#f3ead6' },
  { brick: '#7d9a6a', trim: '#f5ecd2' },
  { brick: '#d0a35c', trim: '#7c4f35' },
  { brick: '#8c6fa3', trim: '#f0dfe9' },
  { brick: '#4f9490', trim: '#f2e6c9' },
  { brick: '#a9857a', trim: '#46586b' },
];

const ROOF_ITEMS: RoofItem[] = ['waterTank', 'garden', 'antenna', 'skylight', 'airUnit', 'flag'];
const ROOF_ITEM_COUNT = 3;

const SHADOW = '#14101a';
const LIGHT = '#ffffff';
const NIGHT = '#0b1026';
const NIGHT_SHARE = 0.48;

export function chooseBuildingLook(
  projectName: string,
  projectNumber: number,
  isDark: boolean,
): BuildingLook {
  const walls = pick(WALL_COLOURS, projectNumber);
  const nightShare = isDark ? NIGHT_SHARE : 0;
  const brick = mixColours(walls.brick, NIGHT, nightShare);
  const trim = mixColours(walls.trim, NIGHT, nightShare);
  const firstItem = turnIntoNumber(projectName);
  return {
    brick,
    brickShade: mixColours(brick, SHADOW, 0.24),
    brickLight: mixColours(brick, LIGHT, 0.14),
    trim,
    trimShade: mixColours(trim, SHADOW, 0.3),
    roofItems: Array.from({ length: ROOF_ITEM_COUNT }, (_, index) =>
      pick(ROOF_ITEMS, firstItem + index),
    ),
  };
}

function turnIntoNumber(text: string): number {
  let result = 0;
  for (const character of text) {
    result = (result * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
  }
  return result;
}

function pick<T>(items: T[], number: number): T {
  return items[number % items.length] as T;
}

function mixColours(from: string, to: string, share: number): string {
  const channels = [1, 3, 5].map((start) => {
    const first = Number.parseInt(from.slice(start, start + 2), 16);
    const second = Number.parseInt(to.slice(start, start + 2), 16);
    return Math.round(first + (second - first) * share)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}
