import { type AgentId, findRoleId, nameAgent } from '../../shared/agents.ts';
import {
  listAgentsInOffice,
  needsOwner,
  readAgentState,
  type GoalView,
} from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement, findElement } from '../dom.ts';
import { drawAgents } from './agentArt.ts';
import { COURIER_ID, Cast } from './cast.ts';
import { chooseRoomColours } from './colours.ts';
import { createDeskLabel, type DeskLabel } from './desks.ts';
import type { Brush } from './pixels.ts';
import { drawRoom } from './roomArt.ts';
import {
  MIN_BAY_WIDTH,
  ROOM_HEIGHT,
  orderSeats,
  planRoom,
  type RoomPlan,
} from './roomPlan.ts';

const LOOP_FRAME_MS = 80;
const NORMAL_PIXEL_SIZE = 2;
const LARGE_PIXEL_SIZE = 3;
const TALL_WINDOW_HEIGHT = 920;
const WIDTH_FOR_LARGE_DESK = 233;
const WIDTH_FOR_SHORT_LABELS = 248;

type Office = { show(teamInfo: TeamInfo, goal: GoalView | undefined): void };

let office: Office | null = null;

export function showOffice(teamInfo: TeamInfo, goal: GoalView | undefined): void {
  office ??= openOffice();
  office.show(teamInfo, goal);
}

function openOffice(): Office {
  const section = findElement('office');
  const canvas = createElement('canvas', { className: 'office-room', ariaHidden: 'true' });
  const alarm = createElement('p', { className: 'office-alarm', role: 'status' });
  const desks = createElement('ul', { className: 'office-desks' });
  section.replaceChildren(canvas, desks, alarm);

  const brush = createBrush(canvas);
  const emptyRoom = createBrush(createElement('canvas', {}));
  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let seatIds: AgentId[] = [COURIER_ID];
  let cast = new Cast(seatIds);
  let labels = new Map<AgentId, DeskLabel>();
  let plan: RoomPlan = planRoom(0, seatIds);
  let cancelNextFrame = () => {};

  new ResizeObserver(rebuildRoom).observe(section);
  window.addEventListener('resize', rebuildRoom);
  darkMode.addEventListener('change', rebuildRoom);
  reducedMotion.addEventListener('change', () => {
    cast.settle(performance.now());
    drawFrame();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) cast.settle(performance.now());
    drawFrame();
  });

  return {
    show(teamInfo, goal) {
      const wantedSeatIds = orderSeats(listAgentsInOffice(goal), COURIER_ID);
      if (wantedSeatIds.join() !== seatIds.join()) seatAgents(wantedSeatIds);
      for (const [id, label] of labels) {
        const member = teamInfo.members.find((candidate) => candidate.id === findRoleId(id));
        label.showFacts(member, goal);
      }
      const alarmText = goal ? describeAlarm(goal) : '';
      if (alarm.textContent !== alarmText) alarm.textContent = alarmText;
      cast.follow(goal, performance.now());
      drawFrame();
    },
  };

  function seatAgents(newSeatIds: AgentId[]): void {
    seatIds = newSeatIds;
    cast = new Cast(seatIds);
    labels = new Map(seatIds.map((id) => [id, createDeskLabel(id)]));
    desks.replaceChildren(...[...labels.values()].map(({ element }) => element));
    rebuildRoom();
  }

  function rebuildRoom(): void {
    const isLarge =
      window.innerHeight >= TALL_WINDOW_HEIGHT &&
      section.clientWidth >= seatIds.length * WIDTH_FOR_LARGE_DESK;
    const screenPixelsPerPixel = Math.max(
      1,
      Math.round((isLarge ? LARGE_PIXEL_SIZE : NORMAL_PIXEL_SIZE) * devicePixelRatio),
    );
    const pixelSize = screenPixelsPerPixel / devicePixelRatio;
    const visibleWidth = Math.ceil(section.clientWidth / pixelSize);
    const neededWidth = seatIds.length * MIN_BAY_WIDTH;
    section.classList.toggle('office-scrolls', neededWidth > visibleWidth);
    plan = planRoom(Math.max(visibleWidth, neededWidth), seatIds);
    for (const { canvas: surface } of [brush, emptyRoom]) {
      surface.width = plan.width;
      surface.height = ROOM_HEIGHT;
    }
    canvas.style.width = `${plan.width * pixelSize}px`;
    section.style.setProperty('--room-height', `${ROOM_HEIGHT * pixelSize}px`);
    const deskWidth = plan.bayWidth * pixelSize;
    section.classList.toggle('office-narrow-desks', deskWidth < WIDTH_FOR_SHORT_LABELS);
    section.style.setProperty('--bay-width', `${deskWidth}px`);
    drawRoom(emptyRoom, plan, chooseRoomColours(darkMode.matches));
    drawFrame();
  }

  function drawFrame(): void {
    cancelNextFrame();
    cancelNextFrame = () => {};
    if (document.hidden || plan.width === 0) return;
    const nowMs = performance.now();
    const canMove = !reducedMotion.matches;
    cast.advance(nowMs, plan.bayWidth, canMove);
    brush.drawImage(emptyRoom.canvas, 0, 0);
    const pictures = cast.createPictures(nowMs, plan, canMove);
    drawAgents(brush, pictures, chooseRoomColours(darkMode.matches));
    for (const [id, label] of labels) label.showLabel(cast.readShownState(id));
    if (cast.isWalking()) {
      const frame = requestAnimationFrame(drawFrame);
      cancelNextFrame = () => cancelAnimationFrame(frame);
    } else if (cast.isChanging(nowMs, canMove)) {
      const timer = setTimeout(drawFrame, LOOP_FRAME_MS);
      cancelNextFrame = () => clearTimeout(timer);
    }
  }
}

function createBrush(canvas: HTMLCanvasElement): Brush {
  const brush = canvas.getContext('2d');
  if (!brush) throw new Error('This browser cannot draw the office');
  return brush;
}

function describeAlarm(goal: GoalView): string {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return listAgentsInOffice(goal)
    .map((id) => ({ id, state: readAgentState(goal, id) }))
    .filter(({ state }) => state.activity === loudActivity)
    .map(({ id, state }) => `${nameAgent(id)}: ${state.detail}`)
    .join('. ');
}
