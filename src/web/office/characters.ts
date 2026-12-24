import { SIGNAL, type RoomColours } from './colours.ts';
import type { Look } from './looks.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';
import type { Heading } from './routes.ts';

export type Eyes = 'ahead' | 'down' | 'up' | 'left' | 'right' | 'closed' | 'happy' | 'wide';
export type Mouth = 'smile' | 'flat' | 'open' | 'worried';
export type Face = { eyes: Eyes; mouth: Mouth };

const EYE_COLOUR = '#1c1420';
const MOUTH_COLOUR = '#5b2426';
const GLASSES_COLOUR = '#0f1513';
const HEADPHONES_COLOUR = '#e4ebe8';

const TORSO: Sprite = [
  '....ooossooo....',
  '..oocccaacccoo..',
  '.oCccccttccccCo.',
  '.occccattacccco.',
  '.occcccttccccco.',
  '.occcccttccccco.',
  '.occcccttccccco.',
  '.occcccccccccco.',
  '.oCccccccccccCo.',
  '..oCCCCCCCCCCo..',
  '..oppppppppppo..',
  '..oppppppppppo..',
];

const RAISED_ARM: Sprite = [
  '..ooo.',
  '.ossso',
  '.ossso',
  '.oaaao',
  '..occo',
  '..occo',
  '..occo',
  '.occo.',
  '.occo.',
  'occco.',
  'occo..',
  'oco...',
];

const TILTED_ARM: Sprite = [
  '......ooo.',
  '.....ossso',
  '.....ossso',
  '....oaaao.',
  '....occo..',
  '...occo...',
  '..occo....',
  '.occo.....',
  'occo......',
  'oco.......',
];

const HAND_ON_HEAD: Sprite = [
  '.ooo.',
  'ossso',
  'ossoo',
  'occo.',
  'occo.',
  'occo.',
  'occoo',
  '.occo',
];

const HAND_ON_CHIN: Sprite = [
  '.ooo.',
  'ossso',
  'osso.',
  '.occo',
  '.occo',
  '.occo',
  '.occo',
  '.oCCo',
];

const FOLDED_ARMS: Sprite = [
  '.occo......occo.',
  '.occcoooooocCco.',
  '..occcassaccco..',
  '...oooossoooo...',
];

const SIDE_TORSO: Sprite = [
  '....oossoo......',
  '....occcaao.....',
  '...occcccato....',
  '...occcccato....',
  '...occcccato....',
  '...occcccato....',
  '...occccccco....',
  '...oCCCCCCCo....',
];

const SIDE_LEGS_TOGETHER: Sprite = [
  '....oppppo......',
  '....oppppo......',
  '....oppppo......',
  '....oppppo......',
  '....oooooo......',
  '....oooooo......',
];

const SIDE_LEGS_APART: Sprite = [
  '....oppppo......',
  '...oppppppo.....',
  '..oppo.oppo.....',
  '..oppo..oppo....',
  '.oooo...ooooo...',
  '.oooo...ooooo...',
];

const FRONT_LEGS: Sprite = [
  '..oppppooppppo..',
  '..oppppooppppo..',
  '..oppppooppppo..',
  '..ooooo..ooooo..',
];

const FRONT_LEGS_STEPPING: Sprite = [
  '..oppppooppppo..',
  '..oppppooppppo..',
  '..ooooo.oppppo..',
  '.........ooooo..',
];

const CARRYING_ARM: Sprite = ['occooooo.', 'occcccaso', '.ooooooo.'];

const SWINGING_ARM: Sprite = ['occo', 'occo', 'occo', 'oaao', 'osso', '.oo.'];

const HEAD_HEIGHT = 11;
const FRONT_LEGS_TOP = 23;
const SIDE_LEGS_TOP = 20;
const SHOULDER_DEPTH = 16;
const LEFT_EYE = -3;
const RIGHT_EYE = 2;
const EYE_TOP = 6;

export const STANDING_HEIGHT = 27;

export function drawFront(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  face: Face,
): void {
  drawSprite(brush, TORSO, look.colours, centre - 8, top + HEAD_HEIGHT);
  drawSprite(brush, look.head.front, look.colours, centre - 8, top - look.head.rise);
  drawFace(brush, look, centre, top, face);
  if (look.extra === 'headphones') drawHeadphones(brush, centre, top);
}

export function drawFrontLegs(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  stepIndex = 0,
): void {
  const isStepping = stepIndex % 2 === 1;
  drawSprite(
    brush,
    isStepping ? FRONT_LEGS_STEPPING : FRONT_LEGS,
    look.colours,
    centre - 8,
    top + FRONT_LEGS_TOP,
    stepIndex % 4 === 3,
  );
}

export function drawBack(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  headShift = 0,
): void {
  const { colours, head } = look;
  const headColours = head.isBald ? colours : findBackOfHeadColours(look);
  drawSprite(brush, TORSO, findBackOfBodyColours(look), centre - 8, top + HEAD_HEIGHT);
  drawSprite(brush, head.front, headColours, centre - 8 + headShift, top - head.rise);
  if (look.extra === 'headphones') drawHeadphones(brush, centre + headShift, top);
}

export function drawFoldedArms(brush: Brush, look: Look, centre: number, top: number): void {
  drawSprite(brush, FOLDED_ARMS, look.colours, centre - 8, top);
}

export function drawThinkingArm(brush: Brush, look: Look, centre: number, headTop: number): void {
  drawSprite(brush, HAND_ON_CHIN, look.colours, centre, headTop + HEAD_HEIGHT - 1);
}

export function drawTypingArms(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  isLeftHandDown: boolean,
): void {
  drawForearm(brush, look, centre - 7, top + (isLeftHandDown ? 1 : 0));
  drawForearm(brush, look, centre + 3, top + (isLeftHandDown ? 0 : 1));
}

export function drawForearm(
  brush: Brush,
  look: Look,
  left: number,
  top: number,
  sleeveLength = 2,
): void {
  const { o, c, s } = look.colours;
  fill(brush, o, left, top - sleeveLength, 4, sleeveLength + 3);
  fill(brush, c, left + 1, top - sleeveLength, 2, sleeveLength);
  fill(brush, s, left + 1, top, 2, 2);
}

export function drawWavingArm(
  brush: Brush,
  look: Look,
  centre: number,
  headTop: number,
  isTilted: boolean,
): void {
  const arm = isTilted ? TILTED_ARM : RAISED_ARM;
  drawSprite(brush, arm, look.colours, centre + 6, headTop + SHOULDER_DEPTH - arm.length);
}

export function drawRaisedArms(brush: Brush, look: Look, centre: number, headTop: number): void {
  const top = headTop + SHOULDER_DEPTH - TILTED_ARM.length;
  drawSprite(brush, TILTED_ARM, look.colours, centre + 6, top);
  drawSprite(brush, TILTED_ARM, look.colours, centre - 16, top, true);
}

export function drawHandsOnHead(brush: Brush, look: Look, centre: number, headTop: number): void {
  drawSprite(brush, HAND_ON_HEAD, look.colours, centre - 10, headTop + 6);
  drawSprite(brush, HAND_ON_HEAD, look.colours, centre + 5, headTop + 6, true);
}

export function drawHeldMug(
  brush: Brush,
  look: Look,
  centre: number,
  headTop: number,
  isDrinking: boolean,
  { outline, paper, paperShade }: RoomColours,
): void {
  const mugTop = headTop + (isDrinking ? 8 : HEAD_HEIGHT + 4);
  const mugLeft = isDrinking ? centre - 1 : centre + 2;
  if (isDrinking) drawForearm(brush, look, centre + 3, mugTop + 5, 3);
  drawFramedBox(brush, outline, paper, mugLeft, mugTop, 6, 6);
  fill(brush, paperShade, mugLeft + 3, mugTop + 1, 2, 4);
  if (!isDrinking) drawForearm(brush, look, centre + 6, mugTop + 3, 3);
}

export function drawSide(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  side: { facesLeft: boolean; stepIndex: number; arm: 'swinging' | 'reaching' | 'carrying' },
  roomColours: RoomColours,
): void {
  const { facesLeft, stepIndex, arm } = side;
  const isStriding = stepIndex % 2 === 1;
  const bodyTop = top + (isStriding ? 3 : 2);
  const left = centre - 8;
  drawSprite(
    brush,
    isStriding ? SIDE_LEGS_APART : SIDE_LEGS_TOGETHER,
    look.colours,
    facesLeft ? left + 1 : left,
    top + SIDE_LEGS_TOP + 1,
    facesLeft,
  );
  drawSprite(brush, SIDE_TORSO, look.colours, left, bodyTop + HEAD_HEIGHT, facesLeft);
  drawSideHead(brush, look, left, bodyTop, facesLeft);
  if (arm === 'swinging') {
    const swing = isStriding ? 1 : 0;
    const armLeft = facesLeft ? centre - 1 - swing : centre - 3 + swing;
    drawSprite(brush, SWINGING_ARM, look.colours, armLeft, bodyTop + 13, facesLeft);
    return;
  }
  if (arm === 'carrying') {
    const paperLeft = facesLeft ? centre - 15 : centre + 5;
    drawHeldPaper(brush, look, paperLeft, bodyTop + 9, roomColours);
  }
  drawSprite(
    brush,
    CARRYING_ARM,
    look.colours,
    facesLeft ? centre - 8 : centre - 1,
    bodyTop + 14,
    facesLeft,
  );
}

export function drawWalking(
  brush: Brush,
  look: Look,
  centre: number,
  feet: number,
  walk: { heading: Heading; stepIndex: number; holdsPaper: boolean },
  roomColours: RoomColours,
): void {
  const { heading, stepIndex, holdsPaper } = walk;
  const top = feet - STANDING_HEIGHT;
  if (heading === 'left' || heading === 'right') {
    const facesLeft = heading === 'left';
    const arm = holdsPaper ? 'carrying' : 'swinging';
    drawSide(brush, look, centre, top, { facesLeft, stepIndex, arm }, roomColours);
    return;
  }
  const bob = stepIndex % 2;
  drawFrontLegs(brush, look, centre, top, stepIndex);
  if (heading === 'up') return drawBack(brush, look, centre, top - bob);
  drawFront(brush, look, centre, top - bob, { eyes: 'ahead', mouth: 'smile' });
  if (holdsPaper) drawHeldPaper(brush, look, centre - 5, top + HEAD_HEIGHT + 2 - bob, roomColours);
}

export function drawOfferedPaper(
  brush: Brush,
  look: Look,
  centre: number,
  headTop: number,
  roomColours: RoomColours,
): void {
  drawHeldPaper(brush, look, centre - 5, headTop + HEAD_HEIGHT + 2, roomColours);
  drawForearm(brush, look, centre - 8, headTop + 19);
  drawForearm(brush, look, centre + 4, headTop + 19);
}

function drawHeldPaper(
  brush: Brush,
  look: Look,
  left: number,
  top: number,
  { paper, ink }: RoomColours,
): void {
  drawFramedBox(brush, look.colours.o, paper, left, top, 10, 11);
  fill(brush, ink, left + 2, top + 2, 5, 1);
  fill(brush, ink, left + 2, top + 4, 6, 1);
}

function drawSideHead(
  brush: Brush,
  look: Look,
  left: number,
  top: number,
  facesLeft: boolean,
): void {
  const { head, colours, extra } = look;
  drawSprite(brush, head.side, { ...colours, e: EYE_COLOUR }, left, top - head.rise, facesLeft);
  const placeAt = (column: number, width: number) =>
    facesLeft ? left + 16 - column - width : left + column;
  if (extra === 'glasses') {
    fill(brush, GLASSES_COLOUR, placeAt(9, 4), top + 5, 4, 1);
    fill(brush, GLASSES_COLOUR, placeAt(9, 4), top + 8, 4, 1);
    fill(brush, GLASSES_COLOUR, placeAt(6, 4), top + 6, 4, 1);
  }
  if (extra === 'beard') fill(brush, colours.h, placeAt(8, 5), top + 9, 5, 2);
  if (extra === 'headphones') {
    fill(brush, HEADPHONES_COLOUR, placeAt(6, 1), top, 1, 5);
    drawFramedBox(brush, GLASSES_COLOUR, HEADPHONES_COLOUR, placeAt(5, 4), top + 4, 4, 5);
  }
}

function findBackOfHeadColours({ colours }: Look): Look['colours'] {
  return { ...colours, s: colours.h, S: colours.h };
}

function findBackOfBodyColours({ colours }: Look): Look['colours'] {
  return { ...colours, a: colours.c, t: colours.c, s: colours.S };
}

function drawFace(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  { eyes, mouth }: Face,
): void {
  if (look.extra === 'glasses') drawGlasses(brush, centre, top);
  if (look.extra === 'beard') {
    fill(brush, look.colours.h, centre - 4, top + 8, 8, 3);
    fill(brush, look.colours.s, centre - 2, top + 8, 4, 1);
  }
  for (const eye of [LEFT_EYE, RIGHT_EYE]) drawEye(brush, look, centre + eye, top + EYE_TOP, eyes);
  drawMouth(brush, centre, top + 9, mouth);
}

function drawEye(brush: Brush, look: Look, x: number, y: number, eyes: Eyes): void {
  switch (eyes) {
    case 'ahead':
      return fill(brush, EYE_COLOUR, x, y, 1, 2);
    case 'down':
      fill(brush, look.colours.S, x, y);
      return fill(brush, EYE_COLOUR, x, y + 1, 1, 1);
    case 'up':
      fill(brush, SIGNAL.light, x, y + 1, 1, 1);
      return fill(brush, EYE_COLOUR, x, y - 1, 1, 2);
    case 'left':
      fill(brush, SIGNAL.light, x, y, 1, 2);
      return fill(brush, EYE_COLOUR, x - 1, y, 1, 2);
    case 'right':
      fill(brush, SIGNAL.light, x, y, 1, 2);
      return fill(brush, EYE_COLOUR, x + 1, y, 1, 2);
    case 'closed':
      return fill(brush, EYE_COLOUR, x - 1, y + 1, 3, 1);
    case 'happy':
      fill(brush, EYE_COLOUR, x, y, 1, 1);
      fill(brush, EYE_COLOUR, x - 1, y + 1, 1, 1);
      return fill(brush, EYE_COLOUR, x + 1, y + 1, 1, 1);
    case 'wide':
      fill(brush, SIGNAL.light, x - 1, y - 1, 3, 3);
      return fill(brush, EYE_COLOUR, x, y, 1, 2);
  }
}

function drawMouth(brush: Brush, centre: number, y: number, mouth: Mouth): void {
  switch (mouth) {
    case 'smile':
      return fill(brush, MOUTH_COLOUR, centre - 1, y, 2, 1);
    case 'flat':
      return fill(brush, MOUTH_COLOUR, centre - 1, y, 1, 1);
    case 'open':
      return fill(brush, MOUTH_COLOUR, centre - 1, y - 1, 2, 2);
    case 'worried':
      return fill(brush, MOUTH_COLOUR, centre - 2, y, 4, 1);
  }
}

function drawGlasses(brush: Brush, centre: number, top: number): void {
  for (const left of [centre - 5, centre]) {
    fill(brush, GLASSES_COLOUR, left + 1, top + 4, 3, 5);
    fill(brush, GLASSES_COLOUR, left, top + 5, 5, 3);
    fill(brush, '#e8f6ff', left + 1, top + 5, 3, 3);
  }
}

function drawHeadphones(brush: Brush, centre: number, top: number): void {
  fill(brush, HEADPHONES_COLOUR, centre - 4, top - 1, 8, 1);
  fill(brush, HEADPHONES_COLOUR, centre - 6, top, 2, 2);
  fill(brush, HEADPHONES_COLOUR, centre + 4, top, 2, 2);
  for (const left of [centre - 8, centre + 5]) {
    drawFramedBox(brush, GLASSES_COLOUR, HEADPHONES_COLOUR, left, top + 4, 3, 5);
  }
}
