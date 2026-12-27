import type { AgentId } from '../../shared/agents.ts';
import {
  listAgentsOnGoal,
  nameWorker,
  needsOwner,
  readAgentState,
  type GoalView,
} from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { redrawOnNewColour } from '../colour/mainColour.ts';
import { createElement, findElement } from '../dom.ts';
import { createBuilding, type Building } from './building.ts';
import { createDataCenter } from './dataCenter.ts';
import { type DataCenterStock, readDataCenterStock } from './dataCenterStock.ts';
import { createOfficeMap } from './map.ts';
import { createOfficeZoom } from './officeZoom.ts';

const MARGIN_IN_VIEW_PX = 24;
const FLOOR_NAME_HEIGHT_PX = 36;

type Place = 'map' | 'building' | 'dataCenter';

type OfficeScene = {
  teamInfo: TeamInfo;
  projects: Project[];
  chats: GoalView[];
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
  const map = createOfficeMap(() => enter('dataCenter'));
  const dataCenter = createDataCenter();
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
  view.replaceChildren(alarm, map.element, street, dataCenter.element);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scene = firstScene;
  let building: Building | null = null;
  let openPlace: Place = firstScene.startsInBuilding ? 'building' : 'map';
  let shownPlace = '';
  let shownAlarm = '';

  new ResizeObserver(fitAgain).observe(view);
  window.addEventListener('resize', fitAgain);
  dataCenter.setMotion(!reducedMotion.matches);
  reducedMotion.addEventListener('change', () => {
    building?.setMotion(!reducedMotion.matches);
    building?.settle();
    dataCenter.setMotion(!reducedMotion.matches);
  });
  document.addEventListener('visibilitychange', () => {
    building?.settle();
    dataCenter.settle();
  });
  redrawOnNewColour(removeBuilding);
  backButton.addEventListener('click', goBackToMap);
  map.element.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest('a')) enter('building');
  });
  section.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || openPlace === 'map') return;
    event.stopPropagation();
    goBackToMap();
  });
  showView();
  followMidnight(showView);

  return {
    show(newScene) {
      scene = newScene;
      showView();
      showAlarm();
    },
  };

  function enter(place: Place): void {
    openPlace = place;
    showView();
    backButton.focus({ preventScroll: true });
  }

  function goBackToMap(): void {
    const leftPlace = openPlace;
    openPlace = 'map';
    shownPlace = '';
    showView();
    if (leftPlace === 'dataCenter') map.focusDataCenter();
    else map.focusOpenOffice();
  }

  function showView(): void {
    map.element.hidden = openPlace !== 'map';
    street.hidden = openPlace !== 'building';
    dataCenter.element.hidden = openPlace !== 'dataCenter';
    backButton.hidden = openPlace === 'map';
    zoom.controls.hidden = openPlace !== 'building';
    heading.textContent = nameOpenPlace();
    if (openPlace === 'map') return map.show(scene.projects, scene.openProjectName, readStock());
    if (openPlace === 'dataCenter') return dataCenter.show(readStock());
    showBuilding();
    showOpenFloor();
  }

  function nameOpenPlace(): string {
    if (openPlace === 'map') return 'Office map';
    return openPlace === 'dataCenter' ? 'Data center' : scene.openProjectName;
  }

  function readStock(): DataCenterStock {
    const ideas = scene.projects.flatMap(({ goalsOldestFirst }) => goalsOldestFirst);
    return readDataCenterStock([...ideas, ...scene.chats], scene.teamInfo.modelLabels);
  }

  function showBuilding(): void {
    const { teamInfo, projects, openGoal, openProjectName } = scene;
    if (building?.projectName !== openProjectName) removeBuilding();
    if (!building) {
      building = createBuilding(openProjectName, scene.startIdea);
      building.setMotion(!reducedMotion.matches);
      block.prepend(building.element);
    }
    const project = projects.find(({ name }) => name === openProjectName);
    building.show(teamInfo, project ?? { name: openProjectName, goalsOldestFirst: [] }, openGoal);
    zoom.fit(building.measureWidth());
  }

  function removeBuilding(): void {
    building?.element.remove();
    building = null;
    shownPlace = '';
  }

  function fitAgain(): void {
    if (view.clientWidth === 0) return;
    if (openPlace === 'map') return map.fit();
    if (openPlace === 'dataCenter') return dataCenter.fit();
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
    if (!desk || openPlace !== 'building') return;
    const { left, right, top, bottom } = desk.getBoundingClientRect();
    const view = street.getBoundingClientRect();
    street.scrollBy({
      left: measureOverflow(left, right, view.left, view.left + street.clientWidth),
      top: measureOverflow(top, bottom, view.top + FLOOR_NAME_HEIGHT_PX, view.bottom),
      behavior,
    });
  }
}

function followMidnight(showNewDay: () => void): void {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  setTimeout(() => {
    showNewDay();
    followMidnight(showNewDay);
  }, midnight.getTime() - Date.now());
}

function measureOverflow(start: number, end: number, viewStart: number, viewEnd: number): number {
  if (end > viewEnd - MARGIN_IN_VIEW_PX) return end - viewEnd + MARGIN_IN_VIEW_PX;
  return Math.min(0, start - viewStart - MARGIN_IN_VIEW_PX);
}

function describeLoudAgents(goal: GoalView): string {
  return listLoudAgents(goal)
    .map(({ id, detail }) => `${nameWorker(goal, id)}: ${detail}`)
    .join('. ');
}

function listLoudAgents(goal: GoalView): { id: AgentId; detail: string }[] {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return listAgentsOnGoal(goal)
    .map((id) => ({ id, ...readAgentState(goal, id) }))
    .filter(({ activity }) => activity === loudActivity);
}
