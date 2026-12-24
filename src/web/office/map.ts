import type { Project } from '../../shared/projects.ts';
import { countOf, createElement } from '../dom.ts';
import { drawPiles, placePiles, type Pile, type PileLayout } from '../sheets.ts';
import {
  countAgentsAtWork,
  findUrgency,
  listByUrgency,
  listWaitingGoals,
  type Urgency,
} from '../stages.ts';
import { chooseRoofItems } from './buildingLooks.ts';
import { MAP_BUILDING_WIDTH, drawMapBuilding, measureMapBuilding } from './mapArt.ts';
import { planMap, type Spot } from './mapPlan.ts';
import { createBrush, sizeForScreen } from './pixels.ts';

const ROOF_ITEM_COUNT = 2;
const LAND_GAP_PX = 7;
const LAND_PILES: PileLayout[] = [
  { across: 0.78, down: 0.16, reach: 0.42, sheetCount: 3, angle: 0.3, isGreen: false, strength: 0.22 },
  { across: 0.16, down: 0.5, reach: 0.5, sheetCount: 4, angle: 0.6, isGreen: false, strength: 0.22 },
  { across: 0.82, down: 0.82, reach: 0.46, sheetCount: 3, angle: 0.1, isGreen: false, strength: 0.22 },
];
const LEGEND: [Urgency, string][] = [
  ['working', 'Agents at work'],
  ['needsOwner', 'Needs you'],
  ['problem', 'Had a problem'],
];

export type OfficeMap = {
  element: HTMLElement;
  show(projects: Project[], openProjectName: string): void;
  fit(): void;
};

export function createOfficeMap(): OfficeMap {
  const ground = createElement('canvas', { className: 'map-ground', ariaHidden: 'true' });
  const places = createElement('ul', { className: 'map-places' });
  const emptyText = createElement('p', {
    className: 'map-empty',
    textContent: 'There is no office here yet. Your first idea builds one.',
  });
  const land = createElement('div', { className: 'map-land' }, ground, places, emptyText);
  const view = createElement('div', { className: 'map-scroll' }, land);
  const element = createElement('div', { className: 'map' }, view, createLegend());
  let projects: Project[] = [];
  let openProjectName = '';
  let shownPlacesKey = '';
  let shownGroundKey = '';

  return {
    element,
    show(newProjects, newOpenProjectName) {
      projects = newProjects;
      openProjectName = newOpenProjectName;
      showMap();
    },
    fit() {
      shownPlacesKey = '';
      shownGroundKey = '';
      showMap();
    },
  };

  function showMap(): void {
    const { clientWidth: widthPx, clientHeight: heightPx } = view;
    if (widthPx === 0) return;
    const { heightPx: landHeightPx, pixelSizePx, spots } = planMap(
      { widthPx, heightPx },
      {
        width: MAP_BUILDING_WIDTH,
        heights: projects.map(({ goalsOldestFirst }) => measureMapBuilding(goalsOldestFirst.length)),
      },
    );
    const busySpots = spots.filter((_, index) => countAgentsAtWork(projects[index]?.goalsOldestFirst ?? []) > 0);
    land.style.height = `${landHeightPx}px`;
    emptyText.hidden = projects.length > 0;

    const placesKey = JSON.stringify([
      openProjectName,
      spots,
      projects.map((project) => [project.name, describeProject(project), listFloors(project)]),
    ]);
    if (placesKey !== shownPlacesKey) {
      shownPlacesKey = placesKey;
      const hadFocus = places.contains(document.activeElement);
      places.replaceChildren(
        ...projects.map((project, index) =>
          createPlace(project, spots[index] as Spot, pixelSizePx, project.name === openProjectName),
        ),
      );
      if (hadFocus) places.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    }

    const groundKey = JSON.stringify([widthPx, landHeightPx, spots, busySpots]);
    if (groundKey === shownGroundKey) return;
    shownGroundKey = groundKey;
    const landSize = { widthPx, heightPx: landHeightPx };
    drawPiles(ground, landSize, [
      ...placePiles(LAND_PILES, landSize, {
        fullReachPx: Math.max(widthPx, landHeightPx),
        gapPx: LAND_GAP_PX,
      }),
      ...spots.map((spot, index) => createPlacePile(spot, index, pixelSizePx, busySpots.includes(spot))),
    ]);
  }
}

function createPlacePile({ x, y }: Spot, index: number, pixelSizePx: number, isGreen: boolean): Pile {
  return {
    x,
    y: y + 24,
    radiusPx: 30 * pixelSizePx + 62,
    sheetCount: 6,
    gapPx: 4,
    angle: 0.25 + (index % 3) * 0.2,
    isGreen,
    strength: 1,
  };
}

function createPlace(
  project: Project,
  { x, y }: Spot,
  pixelSizePx: number,
  isOpen: boolean,
): HTMLElement {
  const { name, goalsOldestFirst } = project;
  const floors = listFloors(project);
  const canvas = createElement('canvas', { ariaHidden: 'true' });
  const brush = createBrush(canvas);
  sizeForScreen(brush, MAP_BUILDING_WIDTH, measureMapBuilding(floors.length), pixelSizePx);
  drawMapBuilding(brush, floors, chooseRoofItems(name, ROOF_ITEM_COUNT));
  const loudestGoal =
    listByUrgency(goalsOldestFirst, ['needsOwner', 'problem', 'working']).at(0) ??
    goalsOldestFirst.at(-1);
  const waitingGoals = listWaitingGoals(goalsOldestFirst);
  const link = createElement(
    'a',
    {
      className: 'map-place',
      href: `#${loudestGoal?.id}`,
      title: `Go into the office of ${name}`,
      ariaCurrent: String(isOpen),
    },
    waitingGoals.length > 0 && createPin(waitingGoals.length, floors.includes('needsOwner')),
    canvas,
    createElement('strong', { className: 'map-name', textContent: name }),
    createElement('span', { className: 'map-facts', textContent: describeProject(project) }),
  );
  const place = createElement('li', {}, link);
  place.style.left = `${x}px`;
  place.style.top = `${y}px`;
  return place;
}

function createPin(waitingCount: number, needsOwner: boolean): HTMLElement {
  const text = needsOwner ? 'Needs you' : 'Had a problem';
  return createElement('span', {
    className: 'map-pin',
    data: { urgency: needsOwner ? 'needsOwner' : 'problem' },
    textContent: waitingCount > 1 ? `${text} (${waitingCount})` : text,
  });
}

function createLegend(): HTMLElement {
  return createElement(
    'ul',
    { className: 'map-legend', ariaLabel: 'What the colours mean' },
    ...LEGEND.map(([urgency, text]) =>
      createElement('li', { className: 'status-mark', data: { urgency }, textContent: text }),
    ),
  );
}

function listFloors({ goalsOldestFirst }: Project): Urgency[] {
  return goalsOldestFirst.map(findUrgency);
}

function describeProject({ goalsOldestFirst }: Project): string {
  const agentCount = countAgentsAtWork(goalsOldestFirst);
  const ideas = countOf(goalsOldestFirst.length, 'idea');
  return agentCount > 0 ? `${ideas}, ${countOf(agentCount, 'agent')} at work` : ideas;
}
