import {
  DEFAULT_MAIN_COLOUR,
  findMainColour,
  type MainColour,
  type MainColourId,
} from '../../shared/mainColours.ts';

const LOGO_FILE = '/mica.svg';

let shownColour: MainColour = DEFAULT_MAIN_COLOUR;
const redraws: (() => void)[] = [];

export function readMainColour(): MainColour {
  return shownColour;
}

export function redrawOnNewColour(redraw: () => void): void {
  redraws.push(redraw);
}

export function showMainColour(colourId: MainColourId): void {
  if (colourId === shownColour.id) return;
  shownColour = findMainColour(colourId);
  document.documentElement.style.setProperty('--main', shownColour.hex);
  for (const logo of document.querySelectorAll<HTMLImageElement>(`img[src*='${LOGO_FILE}']`)) {
    logo.src = addColour(logo.src);
  }
  const tabIcon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (tabIcon) tabIcon.href = addColour(tabIcon.href);
  for (const redraw of redraws) redraw();
}

function addColour(address: string): string {
  const url = new URL(address);
  url.search = shownColour.id;
  return url.href;
}
