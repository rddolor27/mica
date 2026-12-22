import type { RoleId } from '../../shared/events.ts';
import { needsOwner, type GoalView } from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement, findElement } from '../dom.ts';
import { drawAgents } from './agentArt.ts';
import { COURIER_ID, Cast } from './cast.ts';
import { chooseRoomColours } from './colours.ts';
import { createDeskLabel, type DeskLabel } from './desks.ts';
import type { Brush } from './pixels.ts';
import { drawRoom } from './roomArt.ts';
import { ROOM_HEIGHT, orderSeats, planRoom, type RoomPlan } from './roomPlan.ts';

const LOOP_FRAME_MS = 80;
const NORMAL_PIXEL_SIZE = 2;
const LARGE_PIXEL_SIZE = 3;
const TALL_WINDOW_HEIGHT = 920;
const WIDE_OFFICE_WIDTH = 700;

type Office = { show(teamInfo: TeamInfo, goal: GoalView | undefined): void };

let office: Office | null = null;

export function showOffice(teamInfo: TeamInfo, goal: GoalView | undefined): void {
  office ??= openOffice(teamInfo.members.map(({ id }) => id));
  office.show(teamInfo, goal);
}

function openOffice(memberIds: RoleId[]): Office {
  const section = findElement('office');
  const seatIds = orderSeats(memberIds, COURIER_ID);
  const cast = new Cast(seatIds);
  const labels = new Map<RoleId, DeskLabel>(seatIds.map((id) => [id, createDeskLabel(id)]));
  const canvas = createElement('canvas', { className: 'office-room', ariaHidden: 'true' });
  const alarm = createElement('p', { className: 'office-alarm', role: 'status' });
  const desks = createElement(
    'ul',
    { className: 'office-desks' },
    ...[...labels.values()].map(({ element }) => element),
  );
  section.replaceChildren(canvas, desks, alarm);

  const brush = createBrush(canvas);
  const emptyRoom = createBrush(createElement('canvas', {}));
  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let shownGoalId: string | undefined;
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
      for (const member of teamInfo.members) {
        labels.get(member.id)?.showFacts(member, goal, goal?.id === shownGoalId);
      }
      shownGoalId = goal?.id;
      const alarmText = goal ? describeAlarm(goal, teamInfo.members) : '';
      if (alarm.textContent !== alarmText) alarm.textContent = alarmText;
      cast.follow(goal, performance.now());
      drawFrame();
    },
  };

  function rebuildRoom(): void {
    const isLarge =
      window.innerHeight >= TALL_WINDOW_HEIGHT && section.clientWidth >= WIDE_OFFICE_WIDTH;
    const screenPixelsPerPixel = Math.max(
      1,
      Math.round((isLarge ? LARGE_PIXEL_SIZE : NORMAL_PIXEL_SIZE) * devicePixelRatio),
    );
    const pixelSize = screenPixelsPerPixel / devicePixelRatio;
    plan = planRoom(Math.ceil(section.clientWidth / pixelSize), seatIds);
    for (const { canvas: surface } of [brush, emptyRoom]) {
      surface.width = plan.width;
      surface.height = ROOM_HEIGHT;
    }
    canvas.style.width = `${plan.width * pixelSize}px`;
    section.style.setProperty('--room-height', `${ROOM_HEIGHT * pixelSize}px`);
    section.style.setProperty('--bay-width', `${plan.bayWidth * pixelSize}px`);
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

function describeAlarm(goal: GoalView, members: TeamInfo['members']): string {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return members
    .filter(({ id }) => goal.agents[id].activity === loudActivity)
    .map(({ id, title }) => `${title}: ${goal.agents[id].detail}`)
    .join('. ');
}
