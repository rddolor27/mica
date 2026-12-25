export type MainColourId = 'ice-blue' | 'gold' | 'lilac' | 'green';

export type MainColour = { id: MainColourId; label: string; hex: string };

export const DEFAULT_MAIN_COLOUR: MainColour = { id: 'ice-blue', label: 'Ice blue', hex: '#6fc8ff' };

export const MAIN_COLOURS: MainColour[] = [
  DEFAULT_MAIN_COLOUR,
  { id: 'gold', label: 'Gold', hex: '#f2b84b' },
  { id: 'lilac', label: 'Lilac', hex: '#b9a2ff' },
  { id: 'green', label: 'Green', hex: '#3ddc91' },
];

export function findMainColour(colourId: MainColourId): MainColour {
  return MAIN_COLOURS.find(({ id }) => id === colourId) ?? DEFAULT_MAIN_COLOUR;
}
