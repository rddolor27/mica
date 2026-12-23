import { nameAgent } from '../../shared/agents.ts';
import {
  listAgentsInOffice,
  needsOwner,
  readAgentState,
  type GoalView,
} from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement, findElement } from '../dom.ts';
import { describeStage, findUrgency, type Urgency } from '../stages.ts';
import { createBuilding, type Building } from './building.ts';
import { LOBBY_HEIGHT, ROOF_HEIGHT } from './exteriorArt.ts';
import type { Surroundings } from './floor.ts';
import { MIN_BAY_WIDTH, ROOM_HEIGHT } from './roomPlan.ts';

const LARGEST_PIXEL_SIZE = 4;
const LARGEST_HEIGHT_SHARE = 0.46;
const NEAR_EXTERIOR_PIXEL_SIZE = 3;
const WALL_WIDTH = 5;

const CITY_BAY_WIDTH = 80;
const CITY_MIN_PIXEL_SIZE = 0.6;
const CITY_MAX_PIXEL_SIZE = 3;
const CITY_MOST_STRETCH = 2.4;
const CITY_GAP_PX = 36;
const CITY_PLATE_PX = 28;
const CITY_FRAME_PX = 76;

const MOST_CALLS = 2;
const CALL_ORDER: Urgency[] = ['needsOwner', 'problem', 'working'];

export type OfficeScene = {
  teamInfo: TeamInfo;
  projects: Project[];
  openGoal: GoalView | undefined;
  openProjectName: string;
  startsWithAllBuildings?: boolean;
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
  const calls = createElement('p', { className: 'office-calls' });
  const alarm = createElement('p', { className: 'office-alarm', role: 'status' });
  const viewButton = createElement('button', { type: 'button', className: 'button' });
  const buildingRow = createElement('div', { className: 'office-buildings' });
  const street = createElement(
    'div',
    { className: 'office-street' },
    buildingRow,
    createElement('div', { className: 'office-pavement' }),
  );
  section.replaceChildren(
    createElement(
      'div',
      { className: 'office-bar' },
      createElement('h2', { textContent: 'Office' }),
      calls,
      viewButton,
    ),
    alarm,
    street,
  );

  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const buildings = new Map<string, Building>();
  let scene = firstScene;
  let isCityView = startsInCityView();
  let fittedKey = '';
  let shownPlace = '';

  new ResizeObserver(fitAgain).observe(street);
  window.addEventListener('resize', fitAgain);
  darkMode.addEventListener('change', fitAgain);
  reducedMotion.addEventListener('change', () => {
    fitAgain();
    settleEveryone();
  });
  document.addEventListener('visibilitychange', settleEveryone);
  viewButton.addEventListener('click', () => changeView(!isCityView));
  buildingRow.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return;
    const plate = target.closest<HTMLAnchorElement>('a.floor-plate');
    if (plate?.hash === location.hash) changeView(false);
  });
  document.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && isCityView && !document.querySelector('dialog[open]')) changeView(false);
  });
  window.addEventListener('hashchange', () => changeView(startsInCityView()));
  showView();

  return {
    show(newScene) {
      scene = newScene;
      showBuildings();
      showCalls();
      const alarmText = scene.openGoal ? describeAlarm(scene.openGoal) : '';
      if (alarm.textContent !== alarmText) alarm.textContent = alarmText;
      fitWhenNeeded();
      showOpenFloor();
    },
  };

  function startsInCityView(): boolean {
    return scene.startsWithAllBuildings ?? false;
  }

  function changeView(wantsCityView: boolean): void {
    if (wantsCityView === isCityView) return;
    isCityView = wantsCityView;
    showView();
    showBuildings();
    fitAgain();
  }

  function showView(): void {
    section.dataset.view = isCityView ? 'city' : 'building';
    viewButton.textContent = isCityView ? 'Back to the floor' : 'See all buildings';
  }

  function showBuildings(): void {
    const { projects, openProjectName } = scene;
    const isNewProject = projects.every(({ name }) => name !== openProjectName);
    const shownProjects = isNewProject
      ? [...projects, { name: openProjectName, goalsOldestFirst: [] }]
      : projects;
    for (const [name, building] of buildings) {
      if (shownProjects.some((project) => project.name === name)) continue;
      building.element.remove();
      buildings.delete(name);
    }
    for (const project of shownProjects) {
      const building = buildings.get(project.name) ?? addBuilding(project.name);
      const isInThisBuilding = project.name === openProjectName;
      building.element.hidden = !isCityView && !isInThisBuilding;
      building.show(scene.teamInfo, project, { goal: scene.openGoal, isInThisBuilding });
    }
  }

  function addBuilding(name: string): Building {
    const { startIdea } = scene;
    const startIdeaHere =
      startIdea &&
      (() => {
        changeView(false);
        startIdea(name);
      });
    const building = createBuilding(name, buildings.size, startIdeaHere);
    buildings.set(name, building);
    buildingRow.append(building.element);
    return building;
  }

  function fitWhenNeeded(): void {
    const key = JSON.stringify([
      scene.openProjectName,
      listAgentsInOffice(scene.openGoal).length,
      ...[...buildings].map(([name, building]) => [name, building.listSeatCounts()]),
    ]);
    if (key === fittedKey) return;
    fittedKey = key;
    fitBuildings();
  }

  function fitAgain(): void {
    if (street.clientWidth === 0) return changeView(false);
    fitBuildings();
    shownPlace = '';
    showOpenFloor();
  }

  function fitBuildings(): void {
    if (street.clientWidth === 0) return;
    const surroundings: Surroundings = {
      isDark: darkMode.matches,
      canMove: !reducedMotion.matches,
    };
    if (isCityView) fitCity(surroundings);
    else fitOpenBuilding(surroundings);
  }

  function fitOpenBuilding(surroundings: Surroundings): void {
    const wallPx = WALL_WIDTH * NEAR_EXTERIOR_PIXEL_SIZE;
    const widthPx = street.clientWidth;
    const findWidestPixelSize = (seatCount: number) =>
      (widthPx - wallPx * 2) / (seatCount * MIN_BAY_WIDTH);
    const openFloorPixelSize = Math.min(
      LARGEST_PIXEL_SIZE,
      (street.clientHeight * LARGEST_HEIGHT_SHARE) / ROOM_HEIGHT,
      findWidestPixelSize(listAgentsInOffice(scene.openGoal).length),
    );
    buildings.get(scene.openProjectName)?.fit(
      {
        widthPx,
        wallPx,
        exteriorPixelSizePx: NEAR_EXTERIOR_PIXEL_SIZE,
        findFloorPixelSize: (seatCount) =>
          Math.min(openFloorPixelSize, findWidestPixelSize(seatCount)),
      },
      surroundings,
    );
  }

  function fitCity(surroundings: Surroundings): void {
    const all = [...buildings.values()];
    const seatCounts = all.map((building) => building.listSeatCounts());
    const artWidths = seatCounts.map(
      (counts) => Math.max(...counts) * CITY_BAY_WIDTH + WALL_WIDTH * 2,
    );
    const mostFloors = Math.max(...seatCounts.map(({ length }) => length));
    const freeWidthPx = street.clientWidth - CITY_GAP_PX * (all.length + 1);
    const freeHeightPx = street.clientHeight - CITY_FRAME_PX - CITY_PLATE_PX * mostFloors;
    const allArtWidths = artWidths.reduce((sum, width) => sum + width, 0);
    const pixelSizePx = Math.min(
      CITY_MAX_PIXEL_SIZE,
      Math.max(
        CITY_MIN_PIXEL_SIZE,
        Math.min(
          freeWidthPx / allArtWidths,
          freeHeightPx / (ROOF_HEIGHT + LOBBY_HEIGHT + ROOM_HEIGHT * mostFloors),
        ),
      ),
    );
    const stretch = Math.max(
      1,
      Math.min(CITY_MOST_STRETCH, freeWidthPx / (allArtWidths * pixelSizePx)),
    );
    for (const [index, building] of all.entries()) {
      building.fit(
        {
          widthPx: Math.floor((artWidths[index] ?? 0) * pixelSizePx * stretch),
          wallPx: Math.round(WALL_WIDTH * pixelSizePx),
          exteriorPixelSizePx: pixelSizePx,
          findFloorPixelSize: () => pixelSizePx,
        },
        surroundings,
      );
    }
  }

  function showOpenFloor(): void {
    const seatCount = listAgentsInOffice(scene.openGoal).length;
    const place = `${scene.openProjectName}/${scene.openGoal?.id}/${seatCount}`;
    if (place === shownPlace) return;
    shownPlace = place;
    const floor = buildings.get(scene.openProjectName)?.findOpenFloor();
    if (floor) street.scrollTop = floor.offsetTop - (street.clientHeight - floor.offsetHeight) / 2;
  }

  function settleEveryone(): void {
    for (const building of buildings.values()) building.settle();
  }

  function showCalls(): void {
    const otherFloors = scene.projects.flatMap(({ name, goalsOldestFirst }) =>
      goalsOldestFirst
        .map((goal, index) => ({ goal, floorNumber: index + 1, projectName: name }))
        .filter(({ goal }) => goal.id !== scene.openGoal?.id),
    );
    const loudestFirst = CALL_ORDER.flatMap((urgency) =>
      otherFloors.filter(({ goal }) => findUrgency(goal) === urgency),
    );
    const texts = loudestFirst.map(({ goal, floorNumber, projectName }) => {
      const place = projectName === scene.openProjectName ? '' : ` in ${projectName}`;
      return `Floor ${floorNumber}${place}: ${describeStage(goal)}`;
    });
    const key = texts.join();
    if (calls.dataset.key === key) return;
    calls.dataset.key = key;
    calls.replaceChildren(
      ...loudestFirst.slice(0, MOST_CALLS).map(({ goal }, index) =>
        createElement('a', {
          href: `#${goal.id}`,
          data: { urgency: findUrgency(goal) },
          title: texts[index] ?? '',
          textContent: texts[index] ?? '',
        }),
      ),
      loudestFirst.length > MOST_CALLS ? `and ${loudestFirst.length - MOST_CALLS} more` : '',
    );
  }
}

function describeAlarm(goal: GoalView): string {
  const loudActivity = needsOwner(goal) ? 'needsOwner' : 'problem';
  return listAgentsInOffice(goal)
    .map((id) => ({ id, state: readAgentState(goal, id) }))
    .filter(({ state }) => state.activity === loudActivity)
    .map(({ id, state }) => `${nameAgent(id)}: ${state.detail}`)
    .join('. ');
}
