import {
  type AgentId,
  findAgentNumber,
  findRoleId,
  isOwnAgent,
} from '../../shared/agents.ts';
import type { StandardRoleId } from '../../shared/events.ts';
import { pick, turnIntoNumber } from './choices.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';

type BodyPart = 'o' | 'h' | 'H' | 's' | 'S' | 'c' | 'C' | 'a' | 't' | 'p';

export type Look = {
  head: Sprite;
  colours: Record<BodyPart, string>;
  hasGlasses: boolean;
};

export type Eyes = 'ahead' | 'down' | 'up' | 'left' | 'right' | 'closed' | 'happy' | 'wide';
export type Mouth = 'smile' | 'flat' | 'open' | 'worried';
export type WalkLeg = 'carrying' | 'giving' | 'returning';

const EYE_COLOUR = '#1c1420';
const MOUTH_COLOUR = '#5b2426';
const GLASSES_COLOUR = '#0f1513';

const SHORT_HAIR: Sprite = [
  '....oooooooo....',
  '...ohHHHHhhho...',
  '..ohHHHHHhhhho..',
  '..ohHHhhhhhhho..',
  '..ohhhhssshhho..',
  '..ohhsssssssho..',
  '..ohssssssssho..',
  '..osssssssssso..',
  '..osssssssssso..',
  '..oSssssssssSo..',
  '...oSssssssSo...',
  '....oooooooo....',
];

const LONG_BOB: Sprite = [
  '....oooooooo....',
  '..oohHHHhhhhoo..',
  '..ohHHHhhhhhho..',
  '.ohHHhhhhhhhhho.',
  '.ohhhhhhhhhhhho.',
  '.ohhhhhsshhhhho.',
  '.ohhsssssssshho.',
  '.ohhsssssssshho.',
  '.ohhsssssssshho.',
  '.ohhSssssssShho.',
  '.ohhhSssssShhho.',
  '.ohhhoooooohhho.',
  '..ohhoccccohho..',
  '...ooo....ooo...',
];

const SPIKY_HAIR: Sprite = [
  '....oo..oo......',
  '...ohhoohhooo...',
  '..ohHhhhhhhhho..',
  '..ohHHhhhhhhho..',
  '..ohhhhhhhhhho..',
  '..ohhshhsshsho..',
  '..ohssssssssho..',
  '..osssssssssso..',
  '..osssssssssso..',
  '..oSssssssssSo..',
  '...oSssssssSo...',
  '....oooooooo....',
];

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

const WALKING_HEAD: Sprite = [
  '....oooooooo....',
  '...ohHHHHhhho...',
  '..ohHHHHHhhhho..',
  '..ohHHhhhhhhho..',
  '..ohhhhhhsssso..',
  '..ohhhhsssssso..',
  '..ohhhssssseso..',
  '..ohhhssssseso..',
  '..ohhhssssssso..',
  '...ohSsssssso...',
  '....oSssssso....',
  '.....oooooo.....',
];

const WALKING_TORSO: Sprite = [
  '....oossoo......',
  '....occcaao.....',
  '...occcccato....',
  '...occcccato....',
  '...occcccato....',
  '...occcccato....',
  '...occccccco....',
  '...oCCCCCCCo....',
];

const LEGS_TOGETHER: Sprite = [
  '....oppppo......',
  '....oppppo......',
  '....oppppo......',
  '....oppppo......',
  '....oooooo......',
  '....oooooo......',
];

const LEGS_APART: Sprite = [
  '....oppppo......',
  '...oppppppo.....',
  '..oppo.oppo.....',
  '..oppo..oppo....',
  '.oooo...ooooo...',
  '.oooo...ooooo...',
];

const CARRYING_ARM: Sprite = ['occooooo.', 'occcccaso', '.ooooooo.'];

const SWINGING_ARM: Sprite = ['occo', 'occo', 'occo', 'oaao', 'osso', '.oo.'];

const ORCHESTRATOR_LOOK: Look = {
  head: SHORT_HAIR,
  colours: {
    o: '#0f1513',
    h: '#c3cad6',
    H: '#eef1f6',
    s: '#9a6440',
    S: '#7f4f31',
    c: '#4a5a54',
    C: '#37453f',
    a: '#eef3f0',
    t: '#3ddc91',
    p: '#262f2c',
  },
  hasGlasses: false,
};

const ANALYST_LOOK: Look = {
  head: LONG_BOB,
  colours: {
    o: '#1c1412',
    h: '#a8502f',
    H: '#cc7647',
    s: '#f7cda8',
    S: '#e2ab84',
    c: '#2f9a70',
    C: '#207352',
    a: '#f8f1dd',
    t: '#45b688',
    p: '#33403c',
  },
  hasGlasses: false,
};

const WRITER_LOOK: Look = {
  head: LONG_BOB,
  colours: {
    o: '#10110f',
    h: '#2b2724',
    H: '#4d443e',
    s: '#c98d5e',
    S: '#ab7248',
    c: '#a9bdb4',
    C: '#85998f',
    a: '#f3f7f5',
    t: '#207352',
    p: '#38433f',
  },
  hasGlasses: true,
};

const SECOND_WRITER_LOOK: Look = {
  ...WRITER_LOOK,
  head: SHORT_HAIR,
  colours: { ...WRITER_LOOK.colours, h: '#7a4a24', H: '#a56b38', s: '#f3c9a2', S: '#dba67c' },
  hasGlasses: false,
};

const THIRD_WRITER_LOOK: Look = {
  ...WRITER_LOOK,
  head: SPIKY_HAIR,
  colours: { ...WRITER_LOOK.colours, h: '#d8b04a', H: '#f3d684', s: '#8a5636', S: '#6f4329' },
  hasGlasses: false,
};

const QA_LOOK: Look = {
  head: SPIKY_HAIR,
  colours: {
    o: '#0f1513',
    h: '#33403c',
    H: '#5a6a64',
    s: '#eab98c',
    S: '#cf9868',
    c: '#f0f4f2',
    C: '#c2cdc8',
    a: '#2f9a70',
    t: '#2f9a70',
    p: '#4a5753',
  },
  hasGlasses: true,
};

const SECOND_QA_LOOK: Look = {
  ...QA_LOOK,
  head: LONG_BOB,
  colours: { ...QA_LOOK.colours, h: '#4a3226', H: '#70503d', s: '#b57a4e', S: '#96613b' },
};

const LOOKS: Record<StandardRoleId, [Look, ...Look[]]> = {
  orchestrator: [ORCHESTRATOR_LOOK],
  'business-analyst': [ANALYST_LOOK],
  writer: [WRITER_LOOK, SECOND_WRITER_LOOK, THIRD_WRITER_LOOK],
  qa: [QA_LOOK, SECOND_QA_LOOK],
};

const OWN_HEADS = [SHORT_HAIR, LONG_BOB, SPIKY_HAIR];

const OWN_HAIR = [
  { h: '#2b2724', H: '#4d443e' },
  { h: '#6b3f26', H: '#8c5838' },
  { h: '#a8502f', H: '#cc7647' },
  { h: '#d2a857', H: '#eccd86' },
  { h: '#8f9893', H: '#b9c7c1' },
];

const OWN_SKIN = [
  { s: '#f7cda8', S: '#e2ab84' },
  { s: '#e3ad80', S: '#c68f63' },
  { s: '#c98d5e', S: '#ab7248' },
  { s: '#9a6440', S: '#7f4f31' },
  { s: '#6f4530', S: '#583523' },
];

const OWN_CLOTHES = [
  { c: '#3ddc91', C: '#239c63', a: '#e4ebe8', t: '#0f1513', p: '#262f2c' },
  { c: '#e4ebe8', C: '#a9b5b0', a: '#3ddc91', t: '#207352', p: '#33403c' },
  { c: '#1f6145', C: '#174a35', a: '#e4ebe8', t: '#93cdb8', p: '#414c48' },
  { c: '#6d7a76', C: '#55625d', a: '#f3f7f5', t: '#3ddc91', p: '#1f2825' },
  { c: '#93cdb8', C: '#6fa995', a: '#1f2825', t: '#1f6145', p: '#38433f' },
  { c: '#262f2c', C: '#1b2321', a: '#93cdb8', t: '#3ddc91', p: '#55625d' },
  { c: '#4f8a76', C: '#3a6b5b', a: '#eef3f0', t: '#e4ebe8', p: '#262f2c' },
];

export function findLook(agentId: AgentId): Look {
  const roleId = findRoleId(agentId);
  if (isOwnAgent(roleId)) return createOwnLook(agentId);
  const looks = LOOKS[roleId];
  return looks[(findAgentNumber(agentId) - 1) % looks.length] ?? looks[0];
}

function createOwnLook(agentId: AgentId): Look {
  const choose = <T>(kind: string, items: readonly T[]) =>
    pick(items, turnIntoNumber(`${kind} ${agentId}`));
  return {
    head: choose('head', OWN_HEADS),
    colours: {
      o: '#0f1513',
      ...choose('hair', OWN_HAIR),
      ...choose('skin', OWN_SKIN),
      ...choose('clothes', OWN_CLOTHES),
    },
    hasGlasses: choose('glasses', [true, false, false]),
  };
}

const HEAD_HEIGHT = 11;
const SHOULDER_DEPTH = 16;
const LEFT_EYE = -3;
const RIGHT_EYE = 2;
const EYE_TOP = 6;

export function drawFront(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  face: { eyes: Eyes; mouth: Mouth },
): void {
  drawSprite(brush, TORSO, look.colours, centre - 8, top + HEAD_HEIGHT);
  drawSprite(brush, look.head, look.colours, centre - 8, top);
  drawFace(brush, look, centre, top, face);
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

export function drawWalking(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  walk: { facesLeft: boolean; stepIndex: number; leg: WalkLeg },
  roomColours: RoomColours,
): void {
  const isStriding = walk.stepIndex % 2 === 1;
  const bodyTop = isStriding ? top : top + 1;
  const left = centre - 8;
  drawSprite(
    brush,
    isStriding ? LEGS_APART : LEGS_TOGETHER,
    look.colours,
    walk.facesLeft ? left + 1 : left,
    top + 20,
    walk.facesLeft,
  );
  drawSprite(brush, WALKING_TORSO, look.colours, left, bodyTop + HEAD_HEIGHT, walk.facesLeft);
  const headColours = { ...look.colours, e: EYE_COLOUR };
  drawSprite(brush, WALKING_HEAD, headColours, left, bodyTop, walk.facesLeft);
  if (walk.leg === 'returning') {
    const swing = isStriding ? 1 : 0;
    const armLeft = walk.facesLeft ? centre - 1 - swing : centre - 3 + swing;
    drawSprite(brush, SWINGING_ARM, look.colours, armLeft, bodyTop + 13, walk.facesLeft);
    return;
  }
  if (walk.leg === 'carrying') {
    const paperLeft = walk.facesLeft ? centre - 15 : centre + 5;
    drawHeldPaper(brush, look, paperLeft, bodyTop + 9, roomColours);
  }
  drawSprite(
    brush,
    CARRYING_ARM,
    look.colours,
    walk.facesLeft ? centre - 8 : centre - 1,
    bodyTop + 14,
    walk.facesLeft,
  );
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

function drawFace(
  brush: Brush,
  look: Look,
  centre: number,
  top: number,
  { eyes, mouth }: { eyes: Eyes; mouth: Mouth },
): void {
  if (look.hasGlasses) drawGlasses(brush, centre, top);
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
