import { nameAgent, type AgentId } from '../../shared/agents.ts';
import {
  listAgentsOnGoal,
  needsOwner,
  readAgentState,
  type GoalView,
} from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement, findElement } from '../dom.ts';
import { createBuilding, type Building } from './building.ts';
import { createOfficeMap } from './map.ts';
import { createOfficeZoom } from './officeZoom.ts';

const MARGIN_IN_VIEW_PX = 24;
const FLOOR_NAME_HEIGHT_PX = 36;

type OfficeScene = {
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
  const block = createElement(
    'div',
    { className: 'office-block' },
    createElement('div', { className: 'office-pavement' }),
  );
  const street = createElement('div', { className: 'office-street' }, block);
  const zoom = createOfficeZoom(section, street);
  findElement('office-place').replaceChildren(backButton, heading, zoom.controls);
  view.replaceChildren(alarm, map.element, street);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scene = firstScene;
  let building: Building | null = null;
  let isInBuilding = firstScene.startsInBuilding ?? false;
  let shownPlace = '';
  let shownAlarm = '';

  new ResizeObserver(fitAgain).observe(view);
  window.addEventListener('resize', fitAgain);
  reducedMotion.addEventListener('change', () => {
    building?.setMotion(!reducedMotion.matches);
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
      showAlarm();
    },
  };

  function leaveBuilding(): void {
    isInBuilding = false;
    shownPlace = '';
    showView();
    map.element.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }

  function showView(): void {
    map.element.hidden = isInBuilding;
    street.hidden = !isInBuilding;
    backButton.hidden = !isInBuilding;
    zoom.controls.hidden = !isInBuilding;
    heading.textContent = isInBuilding ? scene.openProjectName : 'Office map';
    if (!isInBuilding) return map.show(scene.projects, scene.openProjectName);
    showBuilding();
    showOpenFloor();
  }

  function showBuilding(): void {
    const { teamInfo, projects, openGoal, openProjectName } = scene;
    if (building?.projectName !== openProjectName) {
      building?.element.remove();
      building = createBuilding(openProjectName, scene.startIdea);
      building.setMotion(!reducedMotion.matches);
      block.prepend(building.element);
    }
    const project = projects.find(({ name }) => name === openProjectName);
    building.show(teamInfo, project ?? { name: openProjectName, goalsOldestFirst: [] }, openGoal);
    zoom.fit(building.measureWidth());
  }

  function fitAgain(): void {
    if (view.clientWidth === 0) return;
    if (!isInBuilding) return map.fit();
    shownPlace = '';
    showView();
  }

  function showOpenFloor(): void {
    const place = `${scene.openProjectName}/${scene.openGoal?.id}/${building?.measureWidth()}`;
    const floor = building?.findOpenFloor();
    if (place === shownPlace || !floor || street.clientHeight === 0) return;
    shownPlace = place;
    const freeHeight = Math.max(0, street.clientHeight - floor.offsetHeight);
    street.scrollTop = floor.offsetTop - freeHeight / 2;
    street.scrollLeft = (street.scrollWidth - street.clientWidth) / 2;
    if (scene.openGoal) bringLoudDeskIntoView(scene.openGoal, 'instant');
  }

  function showAlarm(): void {
    const { openGoal } = scene;
    const text = openGoal ? describeLoudAgents(openGoal) : '';
    if (text === shownAlarm) return;
    shownAlarm = text;
    alarm.textContent = text;
    if (openGoal) bringLoudDeskIntoView(openGoal, reducedMotion.matches ? 'instant' : 'smooth');
  }

  function bringLoudDeskIntoView(goal: GoalView, behavior: ScrollBehavior): void {
    const loudAgent = listLoudAgents(goal)[0];
    const desk = loudAgent && building?.findOpenDesk(loudAgent.id);
    if (!desk || !isInBuilding) return;
    const { left, right, top, bottom } = desk.getBoundingClientRect();
    const view = street.getBoundingClientRect();
    street.scrollBy({
      left: measureOverflow(left, right, view.left, view.left + street.clientWidth),
      top: measureOverflow(top, bottom, view.top + FLOOR_NAME_HEIGHT_PX, view.bottom),
      behavior,
    });
  }
}

function measureOverflow(start: number, end: number, viewStart: number, viewEnd: number): number {
  if (end > viewEnd - MARGIN_IN_VIEW_PX) return end - viewEnd + MARGIN_IN_VIEW_PX;
  return Math.min(0, start - viewStart - MARGIN_IN_VIEW_PX);
}

function describeLoudAgents(goal: GoalView): string {
  return listLoudAgents(goal)
    .map(({ id, detail }) => `${nameAgent(id)}: ${detail}`)
    .join('. ');
}

function listLoudAgents(goal: GoalView): { id: AgentId; detail: string }[] {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return listAgentsOnGoal(goal)
    .map((id) => ({ id, ...readAgentState(goal, id) }))
    .filter(({ activity }) => activity === loudActivity);
}
