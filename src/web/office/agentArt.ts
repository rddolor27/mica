import { type AgentId, findRoleId } from '../../shared/agents.ts';
import type { Activity } from '../../shared/agentStates.ts';
import {
  drawBack,
  drawFoldedArms,
  drawForearm,
  drawFront,
  drawFrontLegs,
  drawHandsOnHead,
  drawHeldMug,
  drawOfferedPaper,
  drawRaisedArms,
  drawSide,
  drawThinkingArm,
  drawTypingArms,
  drawWalking,
  drawWavingArm,
  STANDING_HEIGHT,
  type Eyes,
  type Face,
} from './characters.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawDecor } from './decorArt.ts';
import {
  DESK_TOP,
  drawChair,
  drawCheckedPage,
  drawClosedLaptop,
  drawDesk,
  drawMagnifier,
  drawMug,
  drawOpenLaptop,
  drawOpenPages,
} from './furniture.ts';
import { findLook, type Look } from './looks.ts';
import type { Decor, Spot } from './lounge.ts';
import { fill, type Brush } from './pixels.ts';
import type { Seat } from './roomPlan.ts';
import type { Heading, Point } from './routes.ts';
import {
  drawDoneBubble,
  drawFindingsBubble,
  drawGlassScreen,
  drawNeedsYouBubble,
  drawSearchBubble,
  drawSleepMark,
  drawSmoke,
  drawThoughtBubble,
  drawWarningSign,
  type Beat,
} from './signs.ts';

const SEATED_HEAD_TOP = 40;
const STANDING_HEAD_TOP = 34;
const ARMS_TOP = DESK_TOP - 1;
const CHAIR_DEPTH = 57;
const DESK_DEPTH = 82;
const DECOR_DEPTH = 50;
const IDLE_BEAT_MS = 450;
const FRIENDLY: Face = { eyes: 'ahead', mouth: 'smile' };

export type Stance =
  | { kind: 'seated' }
  | { kind: 'atDesk' }
  | { kind: 'walking'; at: Point; heading: Heading; stepIndex: number; holdsPaper: boolean }
  | { kind: 'giving'; at: Point }
  | { kind: 'atSpot'; at: Point; spot: Spot; hasPartner: boolean };

export type AgentPicture = {
  agentId: AgentId;
  seat: Seat;
  activity: Activity;
  stance: Stance;
  beat: Beat;
  idleBeat: Beat;
  isIdle: boolean;
  isCelebrating: boolean;
  handoverDirection: number;
  holdsPaper: boolean;
};

type Layer = { depth: number; draw(): void };

const FACES: Record<Activity, Face> = {
  resting: FRIENDLY,
  handingOver: FRIENDLY,
  reading: { eyes: 'down', mouth: 'flat' },
  searching: { eyes: 'ahead', mouth: 'open' },
  thinking: { eyes: 'up', mouth: 'flat' },
  writing: { eyes: 'down', mouth: 'smile' },
  checking: { eyes: 'down', mouth: 'flat' },
  needsOwner: { eyes: 'ahead', mouth: 'open' },
  problem: { eyes: 'wide', mouth: 'worried' },
  foundProblems: { eyes: 'ahead', mouth: 'flat' },
  done: { eyes: 'happy', mouth: 'smile' },
};

const LIGHTS: Partial<Record<Activity, string>> = {
  reading: SIGNAL.attention,
  searching: SIGNAL.attention,
  thinking: SIGNAL.attention,
  writing: SIGNAL.attention,
  checking: SIGNAL.attention,
  needsOwner: SIGNAL.light,
  problem: SIGNAL.problem,
};

export function drawAgents(
  brush: Brush,
  agents: AgentPicture[],
  standingDecor: Decor[],
  colours: RoomColours,
): void {
  for (const { activity, seat } of agents) {
    const light = LIGHTS[activity];
    if (light) drawInRow(brush, seat.rowTop, () => drawLightPool(brush, seat.centre, light));
  }
  const layers: Layer[] = [
    ...standingDecor.map((decor) => ({
      depth: decor.top + DECOR_DEPTH,
      draw: () => drawDecor(brush, decor, colours),
    })),
    ...agents.flatMap((agent) => listLayers(brush, agent, colours)),
  ];
  for (const { draw } of layers.sort((first, second) => first.depth - second.depth)) draw();
  for (const agent of agents) {
    if (agent.isIdle) continue;
    drawInRow(brush, findSignTop(agent), () => drawSign(brush, agent, colours));
  }
}

function findSignTop({ stance, seat }: AgentPicture): number {
  const place = findStandingPlace(stance);
  return place ? place.y - STANDING_HEIGHT - SEATED_HEAD_TOP : seat.rowTop;
}

export function findStandingPlace(stance: Stance): Point | undefined {
  return 'at' in stance ? stance.at : undefined;
}

function listLayers(brush: Brush, agent: AgentPicture, colours: RoomColours): Layer[] {
  const { rowTop } = agent.seat;
  const place = findStandingPlace(agent.stance);
  return [
    {
      depth: rowTop + CHAIR_DEPTH,
      draw: () => drawInRow(brush, rowTop, () => drawBehindDesk(brush, agent, colours)),
    },
    {
      depth: rowTop + DESK_DEPTH,
      draw: () => drawInRow(brush, rowTop, () => drawDeskWork(brush, agent, colours)),
    },
    ...(place ? [{ depth: place.y, draw: () => drawAway(brush, agent, colours) }] : []),
  ];
}

function drawInRow(brush: Brush, top: number, draw: () => void): void {
  brush.save();
  brush.translate(0, top);
  draw();
  brush.restore();
}

function drawLightPool(brush: Brush, centre: number, colour: string): void {
  for (const [halfWidth, halfHeight] of [[42, 27], [34, 21], [26, 15]] as const) {
    for (let row = -halfHeight; row < halfHeight; row++) {
      const cut = Math.max(0, Math.abs(row) - halfHeight / 2);
      const width = Math.round(halfWidth - cut * 1.2);
      fill(brush, `${colour}12`, centre - width, 68 + row, width * 2, 1);
    }
  }
}

function drawBehindDesk(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { activity, beat, stance } = agent;
  const { centre } = agent.seat;
  const look = findLook(agent.agentId);
  drawChair(brush, centre, colours);
  drawGlassScreen(brush, centre, colours, activity, beat, agent.handoverDirection);
  if (stance.kind === 'atDesk') return drawIdleAtDesk(brush, look, centre, agent.idleBeat);
  if (stance.kind !== 'seated') return;
  const headTop = findHeadTop(agent);
  const face = FACES[activity];
  drawFront(
    brush,
    look,
    centre,
    headTop,
    activity === 'handingOver' ? { ...face, eyes: chooseGlance(agent.handoverDirection) } : face,
  );
  if (activity === 'needsOwner') {
    drawWavingArm(brush, look, centre, headTop, beat(300, 2) === 1);
  }
  if (activity === 'problem') drawHandsOnHead(brush, look, centre, headTop);
  if (agent.isCelebrating) drawRaisedArms(brush, look, centre, headTop);
}

function drawIdleAtDesk(brush: Brush, look: Look, centre: number, idleBeat: Beat): void {
  const isStretching = idleBeat(IDLE_BEAT_MS, 14) > 10;
  const eyes = isStretching ? 'happy' : chooseIdleEyes(idleBeat);
  drawFront(brush, look, centre, STANDING_HEAD_TOP, { eyes, mouth: 'smile' });
  if (isStretching) drawRaisedArms(brush, look, centre, STANDING_HEAD_TOP);
}

function drawAway(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { stance, idleBeat } = agent;
  const look = findLook(agent.agentId);
  switch (stance.kind) {
    case 'seated':
    case 'atDesk':
      return;
    case 'walking':
      drawFootShadow(brush, stance.at, colours);
      return drawWalking(brush, look, stance.at.x, stance.at.y, stance, colours);
    case 'giving': {
      const { at } = stance;
      const side = { facesLeft: true, stepIndex: 0, arm: 'reaching' } as const;
      drawFootShadow(brush, at, colours);
      return drawSide(brush, look, at.x, at.y - STANDING_HEIGHT, side, colours);
    }
    case 'atSpot':
      return drawAtSpot(brush, look, stance, idleBeat, colours);
  }
}

function drawAtSpot(
  brush: Brush,
  look: Look,
  { at, spot, hasPartner }: Extract<Stance, { kind: 'atSpot' }>,
  idleBeat: Beat,
  colours: RoomColours,
): void {
  const headTop = at.y - STANDING_HEIGHT;
  if (spot.pose === 'napping') {
    drawFront(brush, look, at.x, headTop - 2, { eyes: 'closed', mouth: 'flat' });
    return drawSleepMark(brush, at.x + 9, headTop - 9 - idleBeat(IDLE_BEAT_MS * 2, 2), colours);
  }
  drawFootShadow(brush, at, colours);
  if (spot.pose === 'chatting' && hasPartner) {
    const isTalking = idleBeat(IDLE_BEAT_MS * 4, 2) === (spot.facesLeft ? 1 : 0);
    const arm = isTalking && idleBeat(IDLE_BEAT_MS, 2) === 1 ? 'reaching' : 'swinging';
    const side = { facesLeft: spot.facesLeft, stepIndex: 0, arm } as const;
    return drawSide(brush, look, at.x, headTop, side, colours);
  }
  drawFrontLegs(brush, look, at.x, headTop);
  if (spot.pose === 'lookingAway') {
    const headShift = [0, 0, 0, 1, 1, 0, 0, -1][idleBeat(IDLE_BEAT_MS * 2, 8)] ?? 0;
    return drawBack(brush, look, at.x, headTop, headShift);
  }
  const isDrinking = spot.pose === 'drinking' && idleBeat(IDLE_BEAT_MS, 10) > 7;
  const eyes = isDrinking ? 'closed' : chooseIdleEyes(idleBeat);
  drawFront(brush, look, at.x, headTop, { eyes, mouth: 'smile' });
  if (spot.pose === 'drinking') drawHeldMug(brush, look, at.x, headTop, isDrinking, colours);
}

function drawFootShadow(brush: Brush, { x, y }: Point, colours: RoomColours): void {
  fill(brush, colours.floorShade, x - 7, y - 1, 14, 2);
}

function chooseIdleEyes(idleBeat: Beat): Eyes {
  const eyes: Eyes[] = ['ahead', 'ahead', 'ahead', 'closed', 'ahead', 'left', 'ahead', 'right'];
  return eyes[idleBeat(IDLE_BEAT_MS, eyes.length)] ?? 'ahead';
}

function drawDeskWork(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { activity, beat } = agent;
  const { centre } = agent.seat;
  const look = findLook(agent.agentId);
  drawDesk(brush, findRoleId(agent.agentId), centre, colours);
  if (agent.stance.kind !== 'seated') {
    drawClosedLaptop(brush, centre, colours);
    if (activity === 'resting') drawMug(brush, centre + 5, colours);
    return;
  }
  switch (activity) {
    case 'resting':
    case 'foundProblems':
      drawQuietDesk(brush, look, centre, colours);
      return;
    case 'handingOver':
      drawQuietDesk(brush, look, centre, colours);
      if (agent.holdsPaper) drawOfferedPaper(brush, look, centre, SEATED_HEAD_TOP, colours);
      return;
    case 'reading':
      drawOpenPages(brush, centre, colours, Math.max(0, beat(180, 10) - 7));
      drawForearm(brush, look, centre - 13, ARMS_TOP + 3);
      drawForearm(brush, look, centre + 9, ARMS_TOP + 3);
      return;
    case 'searching':
      drawTypingArms(brush, look, centre, ARMS_TOP, beat(260, 2) === 1);
      drawOpenLaptop(brush, centre, colours, colours.water);
      return;
    case 'thinking':
      drawQuietDesk(brush, look, centre, colours);
      drawThinkingArm(brush, look, centre, SEATED_HEAD_TOP);
      return;
    case 'writing':
      drawTypingArms(brush, look, centre, ARMS_TOP, beat(170, 2) === 1);
      drawOpenLaptop(brush, centre, colours, SIGNAL.screenText);
      return;
    case 'checking': {
      drawCheckedPage(brush, centre, colours, beat(600, 5));
      const sweep = [0, 2, 4, 6, 4, 2][beat(160, 6)] ?? 0;
      drawForearm(brush, look, centre - 12, ARMS_TOP + 3);
      drawForearm(brush, look, centre + 1 + sweep, ARMS_TOP + 1);
      drawMagnifier(brush, centre - 4 + sweep, DESK_TOP + 2, colours);
      return;
    }
    case 'needsOwner':
      drawClosedLaptop(brush, centre, colours);
      drawForearm(brush, look, centre - 8, ARMS_TOP + 2, 8);
      return;
    case 'problem':
      drawOpenLaptop(brush, centre, colours, SIGNAL.problem);
      return;
    case 'done':
      if (agent.isCelebrating) drawClosedLaptop(brush, centre, colours);
      else drawQuietDesk(brush, look, centre, colours);
  }
}

function drawQuietDesk(brush: Brush, look: Look, centre: number, colours: RoomColours): void {
  drawClosedLaptop(brush, centre, colours);
  drawFoldedArms(brush, look, centre, ARMS_TOP);
}

function drawSign(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { activity, beat, stance, seat } = agent;
  const centre = findStandingPlace(stance)?.x ?? seat.centre;
  switch (activity) {
    case 'searching':
      return drawSearchBubble(brush, centre + 11, 20 + beat(400, 2), colours);
    case 'thinking':
      return drawThoughtBubble(brush, centre + 9, 23, colours, Math.min(3, beat(350, 4) + 1));
    case 'needsOwner':
      return drawNeedsYouBubble(brush, centre + 7, 13 - beat(300, 2) * 2, colours.outline);
    case 'problem':
      drawSmoke(brush, centre, DESK_TOP, beat(250, 6));
      return drawWarningSign(brush, centre + 9, 19 - beat(600, 2), colours.outline);
    case 'foundProblems':
      return drawFindingsBubble(brush, centre + 13, 22, colours.outline);
    case 'done':
      if (agent.isCelebrating) drawDoneBubble(brush, centre + 13, 22, colours.outline);
      return;
    case 'resting':
    case 'handingOver':
    case 'reading':
    case 'writing':
    case 'checking':
      return;
  }
}

function findHeadTop({ activity, isCelebrating, beat }: AgentPicture): number {
  if (activity === 'needsOwner') return STANDING_HEAD_TOP;
  if (isCelebrating) return STANDING_HEAD_TOP - beat(140, 2) * 2;
  return SEATED_HEAD_TOP;
}

function chooseGlance(direction: number): Eyes {
  if (direction === 0) return 'ahead';
  return direction < 0 ? 'left' : 'right';
}
