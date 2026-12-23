import { type AgentId, findRoleId } from '../../shared/agents.ts';
import type { Activity } from '../../shared/agentStates.ts';
import {
  drawFoldedArms,
  drawForearm,
  drawFront,
  drawHandsOnHead,
  drawOfferedPaper,
  drawRaisedArms,
  drawThinkingArm,
  drawTypingArms,
  drawWalking,
  drawWavingArm,
  findLook,
  type Eyes,
  type Look,
  type Mouth,
  type WalkLeg,
} from './characters.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import {
  DESK_TOP,
  drawChair,
  drawCheckedPage,
  drawClosedLaptop,
  drawDesk,
  drawDeskItem,
  drawMagnifier,
  drawMug,
  drawOpenLaptop,
  drawOpenPages,
  drawRug,
} from './furniture.ts';
import type { Brush } from './pixels.ts';
import {
  drawDoneBubble,
  drawFindingsBubble,
  drawNeedsYouBubble,
  drawSearchBubble,
  drawSleepMark,
  drawSmoke,
  drawThoughtBubble,
  drawWallScreen,
  drawWarningSign,
  type Beat,
} from './signs.ts';

const SEATED_HEAD_TOP = 40;
const STANDING_HEAD_TOP = 35;
const WALKING_HEAD_TOP = 36;
const ARMS_TOP = DESK_TOP - 1;

export type WalkPicture = {
  centre: number;
  facesLeft: boolean;
  stepIndex: number;
  leg: WalkLeg;
};

export type AgentPicture = {
  agentId: AgentId;
  centre: number;
  activity: Activity;
  beat: Beat;
  isCelebrating: boolean;
  handoverDirection: number;
  holdsPaper: boolean;
  walk: WalkPicture | null;
};

const FACES: Record<Activity, { eyes: Eyes; mouth: Mouth }> = {
  resting: { eyes: 'closed', mouth: 'flat' },
  handingOver: { eyes: 'ahead', mouth: 'smile' },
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

export function drawAgents(brush: Brush, agents: AgentPicture[], colours: RoomColours): void {
  for (const agent of agents) drawBehindDesk(brush, agent, colours);
  for (const agent of agents) {
    if (agent.walk) {
      const { centre, ...walk } = agent.walk;
      drawWalking(brush, findLook(agent.agentId), centre, WALKING_HEAD_TOP, walk, colours);
    }
  }
  for (const agent of agents) drawDeskWork(brush, agent, colours);
  for (const agent of agents) drawSign(brush, agent, colours);
}

function drawBehindDesk(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { activity, beat, centre } = agent;
  const look = findLook(agent.agentId);
  drawRug(brush, look, centre, colours);
  drawChair(brush, centre, colours);
  drawWallScreen(brush, centre, colours, activity, beat, agent.handoverDirection);
  if (agent.walk) return;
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

function drawDeskWork(brush: Brush, agent: AgentPicture, colours: RoomColours): void {
  const { activity, beat, centre } = agent;
  const look = findLook(agent.agentId);
  drawDesk(brush, centre, colours);
  drawDeskItem(brush, findRoleId(agent.agentId), centre);
  if (agent.walk) return drawClosedLaptop(brush, centre, colours);
  switch (activity) {
    case 'resting':
      drawQuietDesk(brush, look, centre, colours);
      drawMug(brush, centre + 7, colours);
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
    case 'foundProblems':
      drawQuietDesk(brush, look, centre, colours);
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
  const { activity, beat } = agent;
  const centre = agent.walk?.centre ?? agent.centre;
  switch (activity) {
    case 'resting':
      if (!agent.walk) drawSleepMark(brush, centre + 9, 33, colours);
      return;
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
    case 'handingOver':
    case 'reading':
    case 'writing':
    case 'checking':
      return;
  }
}

function findHeadTop({ activity, isCelebrating, beat }: AgentPicture): number {
  if (activity === 'needsOwner') return STANDING_HEAD_TOP - 1;
  if (isCelebrating) return STANDING_HEAD_TOP - beat(140, 2) * 2;
  return SEATED_HEAD_TOP;
}

function chooseGlance(direction: number): Eyes {
  if (direction === 0) return 'ahead';
  return direction < 0 ? 'left' : 'right';
}
