import type { AgentId } from '../../shared/agents.ts';
import { type GoalView, nameWorker } from '../../shared/goalView.ts';
import { findMember, listAgentsOnFloor, type TeamMember } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { describeStage, findUrgency } from '../stages.ts';
import { drawAgents } from './agentArt.ts';
import { COURIER_ID, Cast } from './cast.ts';
import { createDeskLabel, type DeskLabel } from './desks.ts';
import { createBrush, setArtSize } from './pixels.ts';
import { drawRoom } from './roomArt.ts';
import { planRoom, type RoomPlan } from './roomPlan.ts';
import type { Point } from './routes.ts';
import { drawTaskBoard, listTaskProgress, type TaskProgress } from './taskBoard.ts';
import type { Theme } from './themes.ts';

const BOARD_BLINK_MS = 600;

export type Floor = {
  element: HTMLElement;
  show(members: TeamMember[], goal: GoalView | undefined, isOpen: boolean): void;
  countSeats(): number;
  arrange(columns: number): void;
  setMotion(canMove: boolean): void;
  settle(): void;
  findDesk(agentId: AgentId): HTMLElement | undefined;
};

export function createFloor(floorNumber: number, plate: HTMLElement, theme: Theme): Floor {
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
  const pointedPlace = createElement('span', { className: 'floor-pointed-place' });
  const room = createElement('div', { className: 'floor-room' }, canvas, desks, pointedPlace);
  const element = createElement('li', { className: 'floor' }, plate, room);

  const brush = createBrush(canvas);
  const emptyRoom = createBrush(createElement('canvas', {}));
  const labels = new Map<AgentId, DeskLabel>();
  let agentIds: AgentId[] = [];
  let columns = 0;
  let plan: RoomPlan | null = null;
  let cast: Cast | null = null;
  let tasks: TaskProgress[] = [];
  let canMove = false;
  let shownParts: [TeamMember[], GoalView | undefined, boolean] | null = null;
  let isOnScreen = false;
  let cancelNextFrame = () => {};

  new IntersectionObserver((entries) => {
    isOnScreen = entries.at(-1)?.isIntersecting ?? false;
    cast?.settle(performance.now());
    prepareCanvas();
    drawFrame();
  }).observe(element);

  canvas.addEventListener('click', (event) => {
    const point = findArtPoint(event);
    const agentId = cast?.findAgentAt(point, performance.now());
    if (!agentId) return;
    pointedPlace.style.setProperty('--x', String(point.x));
    pointedPlace.style.setProperty('--y', String(point.y));
    labels.get(agentId)?.openCard(pointedPlace);
  });
  canvas.addEventListener('pointermove', (event) => {
    const agentId = cast?.findAgentAt(findArtPoint(event), performance.now());
    canvas.title = agentId ? nameWorker(shownParts?.[1], agentId) : '';
  });

  return {
    element,
    countSeats: () => agentIds.length,
    findDesk: (agentId) => labels.get(agentId)?.button,

    show(members, goal, isOpen) {
      const parts: typeof shownParts = [members, goal, isOpen];
      if (parts.every((part, index) => part === shownParts?.[index])) return;
      shownParts = parts;

      const urgency = goal ? findUrgency(goal) : 'quiet';
      title.textContent = goal ? goal.title : 'Free for your next idea';
      stage.textContent = goal ? describeStage(goal) : '';
      element.dataset.urgency = urgency;
      element.dataset.open = String(isOpen);
      plate.ariaCurrent = String(isOpen);
      element.dataset.lights = isOpen || urgency !== 'quiet' ? 'on' : 'off';

      const wantedIds = listAgentsOnFloor(goal, members);
      if (wantedIds.join() !== agentIds.join()) {
        agentIds = wantedIds;
        furnish();
      }
      followGoal();
    },

    arrange(newColumns) {
      if (newColumns === columns) return;
      columns = newColumns;
      furnish();
      followGoal();
    },

    setMotion(newCanMove) {
      canMove = newCanMove;
      drawFrame();
    },

    settle() {
      cast?.settle(performance.now());
      drawFrame();
    },
  };

  function furnish(): void {
    if (columns === 0 || agentIds.length === 0) return;
    plan = planRoom(agentIds, COURIER_ID, columns, theme);
    cast = new Cast(plan, `${floorNumber} ${title.textContent}`);
    labels.clear();
    for (const [id, seat] of plan.seats) {
      labels.set(id, createDeskLabel(id, nameWorker(shownParts?.[1], id), seat));
    }
    desks.replaceChildren(...[...labels.values()].map(({ element: label }) => label));
    setArtSize(room, plan.width, plan.height);
    prepareCanvas();
  }

  function followGoal(): void {
    if (!shownParts || !cast) return;
    const [members, goal] = shownParts;
    tasks = listTaskProgress(goal);
    for (const [id, label] of labels) label.showFacts(findMember(members, id), goal);
    cast.follow(goal, performance.now());
    drawFrame();
  }

  function prepareCanvas(): void {
    if (!isOnScreen || !plan) {
      canvas.width = 0;
      return;
    }
    for (const { canvas: target } of [brush, emptyRoom]) {
      target.width = plan.width;
      target.height = plan.height;
    }
    drawRoom(emptyRoom, plan, theme);
  }

  function findArtPoint({ offsetX, offsetY }: MouseEvent): Point {
    const pixelSizePx = canvas.clientWidth / canvas.width;
    return { x: offsetX / pixelSizePx, y: offsetY / pixelSizePx };
  }

  function drawFrame(): void {
    cancelNextFrame();
    cancelNextFrame = () => {};
    if (!isOnScreen || document.hidden || !plan || !cast) return;
    const nowMs = performance.now();
    cast.advance(nowMs, canMove);
    brush.drawImage(emptyRoom.canvas, 0, 0);
    const isBright = canMove && Math.floor(nowMs / BOARD_BLINK_MS) % 2 === 1;
    drawTaskBoard(brush, plan.boardLeft, tasks, theme.colours, isBright);
    drawAgents(brush, cast.createPictures(nowMs, canMove), plan.standingDecor, theme.colours);
    for (const [id, label] of labels) label.showLabel(cast.readShownState(id));
    const delayMs = cast.findNextFrameDelayMs(nowMs, canMove);
    if (delayMs === null) return;
    const timer = setTimeout(drawFrame, delayMs);
    cancelNextFrame = () => clearTimeout(timer);
  }
}
