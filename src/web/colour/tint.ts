import { readMainColour } from './mainColour.ts';

export type Rgb = readonly [red: number, green: number, blue: number];

type Shade = { lightness: number; chroma: number; hue: number };

const HEX_LENGTH = '#rrggbb'.length;
const DRAWN_MAIN_HEX = '#3ddc91';
const DRAWN_MAIN = readShade(parseHex(DRAWN_MAIN_HEX));
const FIRST_DRAWN_HUE = 130;
const LAST_DRAWN_HUE = 200;
const LEAST_CHROMA = 0.002;
const HUE_DRIFT_SHARE = 0.25;
const CHROMA_STEP = 0.002;
const ROUNDING = 0.0005;

const tints = new Map<string, string>();
let tintedForHex = '';

export function tint(drawnHex: string): string {
  const mainHex = readMainColour().hex;
  if (mainHex !== tintedForHex) {
    tints.clear();
    tintedForHex = mainHex;
  }
  const knownTint = tints.get(drawnHex);
  if (knownTint !== undefined) return knownTint;
  const opacityHex = drawnHex.slice(HEX_LENGTH);
  const newTint = `${writeHex(tintRgb(parseHex(drawnHex)))}${opacityHex}`;
  tints.set(drawnHex, newTint);
  return newTint;
}

export function tintRgb(drawn: Rgb): Rgb {
  const mainHex = readMainColour().hex;
  const { lightness, chroma, hue } = readShade(drawn);
  const isDrawnInMain =
    chroma >= LEAST_CHROMA && hue >= FIRST_DRAWN_HUE && hue <= LAST_DRAWN_HUE;
  if (mainHex === DRAWN_MAIN_HEX || !isDrawnInMain) return drawn;
  const main = readShade(parseHex(mainHex));
  const share = Math.min(1, chroma / DRAWN_MAIN.chroma);
  return mixRgb({
    lightness: lightness + (main.lightness - DRAWN_MAIN.lightness) * share,
    chroma: chroma * (main.chroma / DRAWN_MAIN.chroma),
    hue: main.hue + (hue - DRAWN_MAIN.hue) * HUE_DRIFT_SHARE,
  });
}

function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1, HEX_LENGTH), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function writeHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function readShade(rgb: Rgb): Shade {
  const [red, green, blue] = mapRgb(rgb, (channel) => toLinear(channel / 255));
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const greenToRed = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short;
  const blueToYellow = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short;
  return {
    lightness: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    chroma: Math.hypot(greenToRed, blueToYellow),
    hue: ((Math.atan2(blueToYellow, greenToRed) * 180) / Math.PI + 360) % 360,
  };
}

function mixRgb(shade: Shade): Rgb {
  let { chroma } = shade;
  let light = mixLinearRgb(shade);
  while (chroma > 0 && light.some((channel) => channel < -ROUNDING || channel > 1 + ROUNDING)) {
    chroma = Math.max(0, chroma - CHROMA_STEP);
    light = mixLinearRgb({ ...shade, chroma });
  }
  return mapRgb(light, (channel) => Math.round(fromLinear(Math.min(1, Math.max(0, channel))) * 255));
}

function mixLinearRgb({ lightness, chroma, hue }: Shade): Rgb {
  const angle = (hue * Math.PI) / 180;
  const greenToRed = chroma * Math.cos(angle);
  const blueToYellow = chroma * Math.sin(angle);
  const long = (lightness + 0.3963377774 * greenToRed + 0.2158037573 * blueToYellow) ** 3;
  const medium = (lightness - 0.1055613458 * greenToRed - 0.0638541728 * blueToYellow) ** 3;
  const short = (lightness - 0.0894841775 * greenToRed - 1.291485548 * blueToYellow) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function fromLinear(channel: number): number {
  return channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function mapRgb([red, green, blue]: Rgb, change: (channel: number) => number): Rgb {
  return [change(red), change(green), change(blue)];
}
