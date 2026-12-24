import type { Activity } from '../../shared/agentStates.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';

export type Beat = (beatMs: number, beatCount: number) => number;

const SCREEN_TOP = 38;
const SCREEN_WIDTH = 21;
const SCREEN_HEIGHT = 13;

const YOU: Sprite = [
  'xx.xx.xxxxx.xx.xx',
  'xx.xx.xx.xx.xx.xx',
  '.xxx..xx.xx.xx.xx',
  '..x...xx.xx.xx.xx',
  '..x...xx.xx.xx.xx',
  '..x...xxxxx.xxxxx',
];

const TICK: Sprite = [
  '.......xx',
  '......xxx',
  'xx...xxx.',
  'xxx.xxx..',
  '.xxxxx...',
  '..xxx....',
  '...x.....',
];

const CROSS: Sprite = ['xx...xx', 'xxx.xxx', '.xxxxx.', '..xxx..', '.xxxxx.', 'xxx.xxx', 'xx...xx'];

const QUESTION_MARK: Sprite = [
  '.xxxxx.',
  'xxxxxxx',
  'xx...xx',
  '....xxx',
  '...xxx.',
  '...xx..',
  '.......',
  '...xx..',
  '...xx..',
];

const EXCLAMATION_MARK: Sprite = ['xx', 'xx', 'xx', 'xx', '..', 'xx', 'xx'];

const WARNING_SIGN: Sprite = [
  '.........o.........',
  '........oro........',
  '.......orrro.......',
  '......orrrrro......',
  '......orrrrro......',
  '.....orrxxxrro.....',
  '....orrrxxxrrro....',
  '....orrrxxxrrro....',
  '...orrrrxxxrrrro...',
  '..orrrrrrxrrrrrro..',
  '..orrrrrrrrrrrrro..',
  '.orrrrrrrxrrrrrrro.',
  'orrrrrrrxxxrrrrrrro',
  'odddddddddddddddddo',
  '.ooooooooooooooooo.',
];

const MAGNIFIER: Sprite = [
  '..xxxx...',
  '.x....x..',
  'x......x.',
  'x......x.',
  'x......x.',
  'x......x.',
  '.x....x..',
  '..xxxxxx.',
  '......xxx',
  '.......xx',
];

const GLOBE: Sprite = [
  '...ooooo...',
  '..ooooooo..',
  '.ooooooooo.',
  'ooooooooooo',
  'ooooooooooo',
  'ooooooooooo',
  'ooooooooooo',
  'ooooooooooo',
  '.ooooooooo.',
  '..ooooooo..',
  '...ooooo...',
];

const LAND: Sprite = [
  '................',
  '...llll.....ll..',
  '..lllll....llll.',
  '.lllll....llllll',
  '..lll.....lllll.',
  '...l.......llll.',
  '...ll......lll..',
  '...lll......l...',
  '...ll.......l...',
  '...l............',
  '................',
];

const SMALL_Z: Sprite = ['zzzz', '..z.', '.z..', 'zzzz'];
const BIG_Z: Sprite = ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'];

const ARROW_RIGHT: Sprite = ['...x..', '...xx.', 'xxxxxx', '...xx.', '...x..'];

export function drawGlassScreen(
  brush: Brush,
  centre: number,
  colours: RoomColours,
  activity: Activity,
  beat: Beat,
  handoverDirection: number,
): void {
  const left = centre - 33;
  fill(brush, colours.outline, left + 9, SCREEN_TOP + SCREEN_HEIGHT, 3, 12);
  fill(brush, colours.metal, left + 10, SCREEN_TOP + SCREEN_HEIGHT, 1, 12);
  fill(brush, SIGNAL.goodShade, left + 2, SCREEN_TOP - 5, SCREEN_WIDTH + 1, 1);
  fill(brush, SIGNAL.goodShade, left + SCREEN_WIDTH + 2, SCREEN_TOP - 5, 1, 10);
  fill(brush, SIGNAL.good, left, SCREEN_TOP - 3, SCREEN_WIDTH + 1, 1);
  fill(brush, SIGNAL.good, left + SCREEN_WIDTH, SCREEN_TOP - 3, 1, 12);
  fill(brush, colours.outline, left - 2, SCREEN_TOP - 1, SCREEN_WIDTH + 2, SCREEN_HEIGHT + 2);
  fill(brush, colours.screenOn, left - 1, SCREEN_TOP, SCREEN_WIDTH, SCREEN_HEIGHT);
  drawScreenPicture(brush, left - 1, colours, activity, beat, handoverDirection);
}

function drawScreenPicture(
  brush: Brush,
  left: number,
  colours: RoomColours,
  activity: Activity,
  beat: Beat,
  handoverDirection: number,
): void {
  switch (activity) {
    case 'resting':
      return drawDarkScreen(brush, left, colours);
    case 'handingOver':
      return drawHandoverScreen(brush, left, handoverDirection);
    case 'reading':
      return drawReadingScreen(brush, left, beat(300, 5));
    case 'searching':
      return drawGlobeScreen(brush, left, colours, beat(180, 16));
    case 'thinking':
      return drawPausedText(brush, left, beat(500, 2) === 0);
    case 'writing':
      return drawGrowingText(brush, left, beat(170, 24));
    case 'checking':
      return drawChecklist(brush, left, beat(600, 5));
    case 'needsOwner':
      return drawNeedsYouScreen(brush, left);
    case 'problem':
      return drawProblemScreen(brush, left, beat(600, 2) === 0);
    case 'foundProblems':
      return drawFindingsScreen(brush, left);
    case 'done':
      return drawDoneScreen(brush, left);
  }
}

function drawDarkScreen(brush: Brush, left: number, colours: RoomColours): void {
  fill(brush, colours.screenOff, left, SCREEN_TOP, SCREEN_WIDTH, SCREEN_HEIGHT);
  for (let step = 0; step < 7; step++) {
    fill(brush, colours.screenGlint, left + 9 - step, SCREEN_TOP + 2 + step, 2, 1);
    fill(brush, colours.screenGlint, left + 13 - step, SCREEN_TOP + 2 + step, 1, 1);
  }
}

function drawHandoverScreen(brush: Brush, left: number, direction: number): void {
  const paperLeft = direction < 0 ? left + 11 : left + 2;
  fill(brush, SIGNAL.light, paperLeft, SCREEN_TOP + 2, 7, 9);
  for (const row of [4, 6, 8]) {
    fill(brush, SIGNAL.screenTextQuiet, paperLeft + 1, SCREEN_TOP + row, 5, 1);
  }
  if (direction === 0) return;
  drawSprite(
    brush,
    ARROW_RIGHT,
    { x: SIGNAL.attention },
    direction < 0 ? left + 3 : left + 12,
    SCREEN_TOP + 4,
    direction < 0,
  );
}

function drawReadingScreen(brush: Brush, left: number, activeLine: number): void {
  for (let line = 0; line < 5; line++) {
    const colour = line === activeLine ? SIGNAL.attention : SIGNAL.screenTextQuiet;
    fill(brush, colour, left + 2, SCREEN_TOP + 2 + line * 2, 17 - (line % 3) * 3, 1);
  }
}

function drawGlobeScreen(
  brush: Brush,
  left: number,
  colours: RoomColours,
  turn: number,
): void {
  for (const [row, pixels] of GLOBE.entries()) {
    for (const [column, pixel] of [...pixels].entries()) {
      if (pixel !== 'o') continue;
      const isLand = LAND[row]?.[(column + turn) % 16] === 'l';
      const colour = isLand ? SIGNAL.good : colours.water;
      fill(brush, colour, left + 1 + column, SCREEN_TOP + 1 + row, 1, 1);
    }
  }
  for (let line = 0; line < 1 + Math.floor(turn / 4); line++) {
    fill(brush, SIGNAL.screenText, left + 14, SCREEN_TOP + 2 + line * 3, 5 - (line % 2), 1);
  }
}

function drawPausedText(brush: Brush, left: number, isCursorVisible: boolean): void {
  fill(brush, SIGNAL.screenTextQuiet, left + 2, SCREEN_TOP + 3, 15, 1);
  fill(brush, SIGNAL.screenTextQuiet, left + 2, SCREEN_TOP + 5, 11, 1);
  if (isCursorVisible) fill(brush, SIGNAL.light, left + 2, SCREEN_TOP + 7, 2, 3);
}

function drawGrowingText(brush: Brush, left: number, progress: number): void {
  const stepsPerLine = 6;
  for (let line = 0; line < 4; line++) {
    const top = SCREEN_TOP + 2 + line * 3;
    const steps = Math.min(stepsPerLine, progress + 1 - line * stepsPerLine);
    if (steps <= 0) return;
    const width = steps * 2 + (line % 2) * 2;
    fill(brush, SIGNAL.screenText, left + 2, top, width, 1);
    if (steps < stepsPerLine) fill(brush, SIGNAL.light, left + 3 + width, top - 1, 1, 3);
  }
}

function drawChecklist(brush: Brush, left: number, tickCount: number): void {
  for (let line = 0; line < 4; line++) {
    const top = SCREEN_TOP + 1 + line * 3;
    fill(brush, line < tickCount ? SIGNAL.good : SIGNAL.screenTextQuiet, left + 2, top, 2, 2);
    fill(brush, SIGNAL.screenText, left + 6, top + 1, 12 - (line % 2) * 3, 1);
  }
}

function drawNeedsYouScreen(brush: Brush, left: number): void {
  fill(brush, SIGNAL.attention, left, SCREEN_TOP, SCREEN_WIDTH, SCREEN_HEIGHT);
  drawSprite(brush, YOU, { x: SIGNAL.onAttention }, left + 2, SCREEN_TOP + 4);
}

function drawProblemScreen(brush: Brush, left: number, isBright: boolean): void {
  const colour = isBright ? SIGNAL.problem : SIGNAL.problemShade;
  fill(brush, colour, left, SCREEN_TOP, SCREEN_WIDTH, SCREEN_HEIGHT);
  drawSprite(brush, CROSS, { x: SIGNAL.light }, left + 7, SCREEN_TOP + 3);
}

function drawFindingsScreen(brush: Brush, left: number): void {
  for (const [line, colour] of [SIGNAL.good, SIGNAL.problem, SIGNAL.good, SIGNAL.problem].entries()) {
    const top = SCREEN_TOP + 1 + line * 3;
    fill(brush, colour, left + 2, top, 2, 2);
    fill(
      brush,
      colour === SIGNAL.problem ? SIGNAL.problem : SIGNAL.screenText,
      left + 6,
      top + 1,
      12 - (line % 2) * 3,
      1,
    );
  }
}

function drawDoneScreen(brush: Brush, left: number): void {
  fill(brush, SIGNAL.goodShade, left, SCREEN_TOP, SCREEN_WIDTH, SCREEN_HEIGHT);
  drawSprite(brush, TICK, { x: SIGNAL.light }, left + 6, SCREEN_TOP + 3);
}

export function drawSleepMark(brush: Brush, left: number, top: number, colours: RoomColours): void {
  drawSprite(brush, SMALL_Z, { z: colours.sleepMark }, left, top + 6);
  drawSprite(brush, BIG_Z, { z: colours.sleepMark }, left + 5, top);
}

export function drawThoughtBubble(
  brush: Brush,
  left: number,
  top: number,
  colours: RoomColours,
  dotCount: number,
): void {
  drawFramedBox(brush, colours.outline, SIGNAL.light, left, top + 15, 3, 3);
  drawFramedBox(brush, colours.outline, SIGNAL.light, left + 2, top + 11, 4, 4);
  drawRoundedBox(brush, colours.outline, SIGNAL.light, left + 3, top, 19, 11);
  for (let dot = 0; dot < dotCount; dot++) {
    fill(brush, colours.metalDark, left + 6 + dot * 5, top + 4, 3, 3);
  }
}

export function drawSearchBubble(
  brush: Brush,
  left: number,
  top: number,
  colours: RoomColours,
): void {
  drawRoundedBox(brush, colours.outline, SIGNAL.light, left, top, 15, 16);
  drawSprite(brush, MAGNIFIER, { x: colours.metalDark }, left + 3, top + 3);
}

export function drawNeedsYouBubble(brush: Brush, left: number, top: number, outline: string): void {
  drawRoundedBox(brush, outline, SIGNAL.attention, left, top, 19, 17);
  fill(brush, SIGNAL.attentionShade, left + 2, top + 14, 15, 1);
  fill(brush, outline, left + 2, top + 16, 6, 3);
  fill(brush, outline, left + 1, top + 18, 4, 2);
  fill(brush, SIGNAL.attention, left + 3, top + 15, 4, 3);
  fill(brush, SIGNAL.attention, left + 2, top + 18, 2, 1);
  drawSprite(brush, QUESTION_MARK, { x: SIGNAL.onAttention }, left + 6, top + 4);
}

export function drawWarningSign(brush: Brush, left: number, top: number, outline: string): void {
  drawSprite(
    brush,
    WARNING_SIGN,
    { o: outline, r: SIGNAL.problem, d: SIGNAL.problemShade, x: SIGNAL.light },
    left,
    top,
  );
}

export function drawDoneBubble(brush: Brush, left: number, top: number, outline: string): void {
  drawRoundedBox(brush, outline, SIGNAL.good, left, top, 15, 13);
  drawSprite(brush, TICK, { x: SIGNAL.light }, left + 3, top + 3);
}

export function drawFindingsBubble(
  brush: Brush,
  left: number,
  top: number,
  outline: string,
): void {
  drawRoundedBox(brush, outline, SIGNAL.light, left, top, 10, 13);
  drawSprite(brush, EXCLAMATION_MARK, { x: SIGNAL.problem }, left + 4, top + 3);
}

export function drawSmoke(brush: Brush, centre: number, bottom: number, phase: number): void {
  for (const [index, offset] of [-13, 14, -16, 11].entries()) {
    const rise = ((phase + index * 2) % 6) * 3;
    const size = 2 + Math.floor(rise / 6);
    fill(brush, SIGNAL.smoke, centre + offset, bottom - rise, size, size);
  }
}

function drawRoundedBox(
  brush: Brush,
  frameColour: string,
  innerColour: string,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  fill(brush, frameColour, left + 2, top, width - 4, height);
  fill(brush, frameColour, left + 1, top + 1, width - 2, height - 2);
  fill(brush, frameColour, left, top + 2, width, height - 4);
  fill(brush, innerColour, left + 2, top + 1, width - 4, height - 2);
  fill(brush, innerColour, left + 1, top + 2, width - 2, height - 4);
}
