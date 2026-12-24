export type RoofItem = 'waterTank' | 'antenna' | 'airUnit' | 'garden' | 'skylight' | 'flag';

export const STONE = {
  brick: '#38433f',
  brickShade: '#29322f',
  brickLight: '#4a5753',
  trim: '#5c6a65',
  trimShade: '#404b47',
};

const ROOF_ITEMS: RoofItem[] = ['waterTank', 'garden', 'antenna', 'skylight', 'airUnit', 'flag'];

export function chooseRoofItems(projectName: string, count: number): RoofItem[] {
  const firstItem = turnIntoNumber(projectName);
  return Array.from({ length: count }, (_, index) => pick(ROOF_ITEMS, firstItem + index));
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
