import { nameAgent } from '../../shared/agents.ts';
import {
  listAgentsOnGoal,
  needsOwner,
  readAgentState,
  type GoalView,
} from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import { listAgentsOnFloor, listMembers, type TeamInfo } from '../../shared/teamInfo.ts';
import { createElement, findElement } from '../dom.ts';
import { createBuilding, type Building } from './building.ts';
import { createOfficeMap } from './map.ts';
import { MIN_BAY_WIDTH, ROOM_HEIGHT } from './roomPlan.ts';

const LARGEST_PIXEL_SIZE = 4;
const LARGEST_HEIGHT_SHARE = 0.46;

export type OfficeScene = {
  teamInfo: TeamInfo;
  projects: Project[];
  openGoal: GoalView | undefined;
  openProjectName: string;
  startsInBuilding?: boolean;
  startIdea?(projectName: string): void;
};

type Office = { show(scene: OfficeScene): void };

let office: Office | null = null;

export function showOffice(scene: OfficeScene): void {
  office ??= openOffice(scene);
  office.show(scene);
}

function openOffice(firstScene: OfficeScene): Office {
  const section = findElement('office');
  const view = findElement('office-view');
  const alarm = createElement('p', { className: 'office-alarm', role: 'status' });
  const map = createOfficeMap();
  const heading = createElement('h2', {});
  const backButton = createElement('button', {
    type: 'button',
    className: 'button office-back',
    textContent: 'Back to the map',
  });
  const street = createElement(
    'div',
    { className: 'office-street' },
    createElement('div', { className: 'office-pavement' }),
  );
  findElement('office-place').replaceChildren(backButton, heading);
  view.replaceChildren(alarm, map.element, street);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scene = firstScene;
  let building: Building | null = null;
  let isInBuilding = firstScene.startsInBuilding ?? false;
  let fittedKey = '';
  let shownPlace = '';

  new ResizeObserver(fitAgain).observe(view);
  window.addEventListener('resize', fitAgain);
  reducedMotion.addEventListener('change', () => {
    fitAgain();
    building?.settle();
  });
  document.addEventListener('visibilitychange', () => building?.settle());
  backButton.addEventListener('click', leaveBuilding);
  map.element.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element) || !target.closest('a')) return;
    isInBuilding = true;
    showView();
    backButton.focus({ preventScroll: true });
  });
  section.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isInBuilding) return;
    event.stopPropagation();
    leaveBuilding();
  });
  showView();

  return {
    show(newScene) {
      scene = newScene;
      showView();
      const alarmText = scene.openGoal ? describeAlarm(scene.openGoal) : '';
      if (alarm.textContent !== alarmText) alarm.textContent = alarmText;
    },
  };

  function leaveBuilding(): void {
    isInBuilding = false;
    showView();
    map.element.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }

  function showView(): void {
    map.element.hidden = isInBuilding;
    street.hidden = !isInBuilding;
    backButton.hidden = !isInBuilding;
    heading.textContent = isInBuilding ? scene.openProjectName : 'Office map';
    if (!isInBuilding) return map.show(scene.projects, scene.openProjectName);
    showBuilding();
    fitWhenNeeded();
    showOpenFloor();
  }

  function showBuilding(): void {
    const { teamInfo, projects, openGoal, openProjectName } = scene;
    if (building?.projectName !== openProjectName) {
      building?.element.remove();
      building = createBuilding(openProjectName, scene.startIdea);
      street.prepend(building.element);
    }
    const project = projects.find(({ name }) => name === openProjectName);
    building.show(teamInfo, project ?? { name: openProjectName, goalsOldestFirst: [] }, openGoal);
  }

  function countOpenSeats(): number {
    const members = listMembers(scene.teamInfo, scene.openProjectName);
    return listAgentsOnFloor(scene.openGoal, members).length;
  }

  function fitWhenNeeded(): void {
    const key = JSON.stringify([
      scene.openProjectName,
      countOpenSeats(),
      building?.listSeatCounts(),
    ]);
    if (key === fittedKey) return;
    fittedKey = key;
    fitBuilding();
  }

  function fitAgain(): void {
    if (view.clientWidth === 0) return;
    if (!isInBuilding) return map.fit();
    fitBuilding();
    shownPlace = '';
    showOpenFloor();
  }

  function fitBuilding(): void {
    if (street.clientWidth === 0) return;
    const findWidestPixelSize = (roomWidthPx: number, seatCount: number) =>
      roomWidthPx / (seatCount * MIN_BAY_WIDTH);
    const openSeatCount = countOpenSeats();
    building?.fit(
      {
        widthPx: street.clientWidth,
        findFloorPixelSize: (roomWidthPx, seatCount) =>
          Math.min(
            LARGEST_PIXEL_SIZE,
            (street.clientHeight * LARGEST_HEIGHT_SHARE) / ROOM_HEIGHT,
            findWidestPixelSize(roomWidthPx, openSeatCount),
            findWidestPixelSize(roomWidthPx, seatCount),
          ),
      },
      !reducedMotion.matches,
    );
  }

  function showOpenFloor(): void {
    const place = `${scene.openProjectName}/${scene.openGoal?.id}/${countOpenSeats()}`;
    if (place === shownPlace) return;
    shownPlace = place;
    const floor = building?.findOpenFloor();
    if (floor) street.scrollTop = floor.offsetTop - (street.clientHeight - floor.offsetHeight) / 2;
  }
}

function describeAlarm(goal: GoalView): string {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return listAgentsOnGoal(goal)
    .map((id) => ({ id, state: readAgentState(goal, id) }))
    .filter(({ state }) => state.activity === loudActivity)
    .map(({ id, state }) => `${nameAgent(id)}: ${state.detail}`)
    .join('. ');
}
