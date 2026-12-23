import { type AgentId, findRoleId } from '../../shared/agents.ts';
import { listAgentsInOffice, type GoalView } from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { describeStage, findUrgency } from '../stages.ts';
import { drawAgents } from './agentArt.ts';
import { COURIER_ID, Cast } from './cast.ts';
import { chooseRoomColours } from './colours.ts';
import { createDeskLabel, type DeskLabel } from './desks.ts';
import { createBrush, sizeForScreen } from './pixels.ts';
import { drawRoom } from './roomArt.ts';
import { ROOM_HEIGHT, orderSeats, planRoom, type RoomPlan } from './roomPlan.ts';

const WIDTH_FOR_SHORT_LABELS = 248;
const WIDTH_FOR_ACTIVITY = 96;

export type Surroundings = { isDark: boolean; canMove: boolean };

export type FloorSize = { widthPx: number; pixelSizePx: number };

export type Floor = {
  element: HTMLElement;
  show(teamInfo: TeamInfo, goal: GoalView | undefined, isOpen: boolean): void;
  countSeats(): number;
  fit(size: FloorSize, surroundings: Surroundings): void;
  settle(): void;
};

export function createFloor(floorNumber: number, plate: HTMLElement): Floor {
  const stage = createElement('span', { className: 'floor-stage' });
  const title = createElement('span', { className: 'floor-title' });
  plate.classList.add('floor-plate');
  plate.append(
    createElement('span', { className: 'floor-number', textContent: `Floor ${floorNumber}` }),
    title,
    stage,
  );
  const canvas = createElement('canvas', { className: 'floor-canvas', ariaHidden: 'true' });
  const desks = createElement('ul', { className: 'floor-desks' });
  const room = createElement('div', { className: 'floor-room' }, canvas, desks);
  const element = createElement('li', { className: 'floor' }, plate, room);

  const brush = createBrush(canvas);
  const emptyRoom = createBrush(createElement('canvas', {}));
  let seatIds: AgentId[] = [COURIER_ID];
  let cast = new Cast(seatIds);
  let labels = new Map<AgentId, DeskLabel>();
  let plan: RoomPlan = planRoom(0, seatIds);
  let size: FloorSize = { widthPx: 0, pixelSizePx: 1 };
  let surroundings: Surroundings = { isDark: false, canMove: false };
  let shownParts: unknown[] = [];
  let isOnScreen = false;
  let cancelNextFrame = () => {};

  new IntersectionObserver((entries) => {
    isOnScreen = entries.at(-1)?.isIntersecting ?? false;
    if (isOnScreen) {
      cast.settle(performance.now());
      buildRoom();
    } else {
      canvas.width = 0;
    }
    drawFrame();
  }).observe(element);

  return {
    element,
    countSeats: () => seatIds.length,

    show(teamInfo, goal, isOpen) {
      const parts = [teamInfo, goal, isOpen];
      if (parts.every((part, index) => part === shownParts[index])) return;
      shownParts = parts;

      const urgency = goal ? findUrgency(goal) : 'quiet';
      title.textContent = goal ? goal.title : 'Free for your next idea';
      stage.textContent = goal ? describeStage(goal) : '';
      element.dataset.urgency = urgency;
      element.dataset.open = String(isOpen);
      plate.ariaCurrent = String(isOpen);
      element.dataset.lights = isOpen || urgency !== 'quiet' ? 'on' : 'off';

      const wantedSeatIds = orderSeats(listAgentsInOffice(goal), COURIER_ID);
      if (wantedSeatIds.join() !== seatIds.join()) seatAgents(wantedSeatIds);
      for (const [id, label] of labels) {
        const member = teamInfo.members.find((candidate) => candidate.id === findRoleId(id));
        label.showFacts(member, goal);
      }
      cast.follow(goal, performance.now());
      drawFrame();
    },

    fit(newSize, newSurroundings) {
      size = newSize;
      surroundings = newSurroundings;
      const deskWidthPx = buildRoom();
      element.classList.toggle('floor-narrow-desks', deskWidthPx < WIDTH_FOR_SHORT_LABELS);
      element.classList.toggle('floor-tiny-desks', deskWidthPx < WIDTH_FOR_ACTIVITY);
      element.style.setProperty('--room-height', `${ROOM_HEIGHT * size.pixelSizePx}px`);
      element.style.setProperty('--bay-width', `${deskWidthPx}px`);
      drawFrame();
    },

    settle() {
      cast.settle(performance.now());
      drawFrame();
    },
  };

  function seatAgents(newSeatIds: AgentId[]): void {
    seatIds = newSeatIds;
    cast = new Cast(seatIds);
    labels = new Map(seatIds.map((id) => [id, createDeskLabel(id)]));
    desks.replaceChildren(...[...labels.values()].map(({ element: label }) => label));
    if (size.widthPx > 0) buildRoom();
  }

  function buildRoom(): number {
    plan = planRoom(Math.ceil(size.widthPx / size.pixelSizePx), seatIds);
    if (isOnScreen) {
      sizeForScreen(brush, plan.width, ROOM_HEIGHT, size.pixelSizePx);
      emptyRoom.canvas.width = plan.width;
      emptyRoom.canvas.height = ROOM_HEIGHT;
      drawRoom(emptyRoom, plan, chooseRoomColours(surroundings.isDark));
    }
    return plan.bayWidth * size.pixelSizePx;
  }

  function drawFrame(): void {
    cancelNextFrame();
    cancelNextFrame = () => {};
    if (!isOnScreen || document.hidden || plan.width === 0) return;
    const nowMs = performance.now();
    const { canMove, isDark } = surroundings;
    cast.advance(nowMs, plan.bayWidth, canMove);
    brush.drawImage(emptyRoom.canvas, 0, 0);
    drawAgents(brush, cast.createPictures(nowMs, plan, canMove), chooseRoomColours(isDark));
    for (const [id, label] of labels) label.showLabel(cast.readShownState(id));
    const delayMs = cast.findNextFrameDelayMs(nowMs, canMove);
    if (cast.isWalking()) {
      const frame = requestAnimationFrame(drawFrame);
      cancelNextFrame = () => cancelAnimationFrame(frame);
    } else if (delayMs !== null) {
      const timer = setTimeout(drawFrame, delayMs);
      cancelNextFrame = () => clearTimeout(timer);
    }
  }
}
