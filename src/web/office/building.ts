import type { GoalView } from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { chooseBuildingLook } from './buildingLooks.ts';
import { chooseRoomColours } from './colours.ts';
import { LOBBY_HEIGHT, ROOF_HEIGHT, drawLobby, drawRoof } from './exteriorArt.ts';
import { createFloor, type Floor, type Surroundings } from './floor.ts';
import { createBrush, sizeForScreen } from './pixels.ts';

const FREE_FLOOR = 'free';

export type BuildingSize = {
  widthPx: number;
  wallPx: number;
  exteriorPixelSizePx: number;
  findFloorPixelSize(seatCount: number): number;
};

export type Building = {
  element: HTMLElement;
  show(teamInfo: TeamInfo, project: Project, openFloor: OpenFloor): void;
  listSeatCounts(): number[];
  fit(size: BuildingSize, surroundings: Surroundings): void;
  settle(): void;
  findOpenFloor(): HTMLElement | null;
};

export type OpenFloor = { goal: GoalView | undefined; isInThisBuilding: boolean };

export function createBuilding(
  projectName: string,
  projectNumber: number,
  startIdea: (() => void) | undefined,
): Building {
  const roof = createElement('canvas', { className: 'building-roof', ariaHidden: 'true' });
  const lobby = createElement('canvas', { className: 'building-lobby', ariaHidden: 'true' });
  const floorList = createElement('ul', { className: 'building-floors' });
  const element = createElement(
    'article',
    { className: 'building', ariaLabel: `Project ${projectName}` },
    roof,
    createElement('h3', { className: 'building-name', textContent: projectName }),
    floorList,
    lobby,
  );
  const roofBrush = createBrush(roof);
  const lobbyBrush = createBrush(lobby);
  const floors = new Map<string, Floor>();
  let freeFloorNumber = 0;

  return {
    element,
    listSeatCounts: () => [...floors.values()].map((floor) => floor.countSeats()),
    settle: () => floors.forEach((floor) => floor.settle()),
    findOpenFloor: () => floorList.querySelector<HTMLElement>('[data-open="true"]'),

    show(teamInfo, { goalsOldestFirst }, { goal: openGoal, isInThisBuilding }) {
      for (const [index, goal] of goalsOldestFirst.entries()) {
        const floor = floors.get(goal.id) ?? addFloor(goal.id, index + 1, createGoalPlate(goal.id));
        floor.show(teamInfo, goal, goal.id === openGoal?.id);
      }
      showFreeFloor(teamInfo, goalsOldestFirst.length + 1, isInThisBuilding && !openGoal);
    },

    fit({ widthPx, wallPx, exteriorPixelSizePx, findFloorPixelSize }, surroundings) {
      const look = chooseBuildingLook(projectName, projectNumber, surroundings.isDark);
      const colours = chooseRoomColours(surroundings.isDark);
      const artWidth = Math.ceil(widthPx / exteriorPixelSizePx);
      sizeForScreen(roofBrush, artWidth, ROOF_HEIGHT, exteriorPixelSizePx);
      sizeForScreen(lobbyBrush, artWidth, LOBBY_HEIGHT, exteriorPixelSizePx);
      drawRoof(roofBrush, artWidth, look, colours);
      drawLobby(lobbyBrush, artWidth, look, colours);

      element.style.width = `${widthPx}px`;
      element.style.setProperty('--wall', `${wallPx}px`);
      element.style.setProperty('--exterior-pixel', `${exteriorPixelSizePx}px`);
      element.style.setProperty('--outline', colours.outline);
      element.style.setProperty('--brick', look.brick);
      element.style.setProperty('--brick-shade', look.brickShade);
      for (const floor of floors.values()) {
        const pixelSizePx = findFloorPixelSize(floor.countSeats());
        floor.fit({ widthPx: widthPx - wallPx * 2, pixelSizePx }, surroundings);
      }
    },
  };

  function addFloor(id: string, floorNumber: number, plate: HTMLElement): Floor {
    const floor = createFloor(floorNumber, plate);
    floors.set(id, floor);
    floorList.prepend(floor.element);
    return floor;
  }

  function showFreeFloor(teamInfo: TeamInfo, floorNumber: number, isOpen: boolean): void {
    if (floorNumber !== freeFloorNumber) {
      floors.get(FREE_FLOOR)?.element.remove();
      freeFloorNumber = floorNumber;
      addFloor(FREE_FLOOR, floorNumber, createFreePlate());
    }
    floors.get(FREE_FLOOR)?.show(teamInfo, undefined, isOpen);
  }

  function createGoalPlate(goalId: string): HTMLElement {
    return createElement('a', { href: `#${goalId}` });
  }

  function createFreePlate(): HTMLElement {
    if (!startIdea) return createElement('div', {});
    const plate = createElement('button', { type: 'button' });
    plate.addEventListener('click', startIdea);
    return plate;
  }
}
