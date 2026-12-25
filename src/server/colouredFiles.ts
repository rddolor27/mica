import { DEFAULT_MAIN_COLOUR, findMainColour, type MainColourId } from '../shared/mainColours.ts';

export const MAIN_COLOUR_STYLE_PATH = '/web/mainColour.css';
export const LOGO_FILE_NAME = 'mica.svg';

export function writeMainColourStyle(colourId: MainColourId): string {
  return `:root {\n  --main: ${findMainColour(colourId).hex};\n}\n`;
}

export function colourLogo(logo: string, colourId: MainColourId): string {
  return logo.replaceAll(DEFAULT_MAIN_COLOUR.hex, findMainColour(colourId).hex);
}
