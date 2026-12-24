import type { GoalView } from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import { listMembers, type TeamInfo, type TeamMember } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { chooseRoofItems } from './buildingLooks.ts';
import { LOBBY_HEIGHT, ROOF_HEIGHT, drawLobby, drawRoof } from './exteriorArt.ts';
import { createFloor, type Floor } from './floor.ts';
import { createBrush, sizeForScreen } from './pixels.ts';

const FREE_FLOOR = 'free';
const EXTERIOR_PIXEL_SIZE_PX = 3;
const WALL_PX = 15;
const ROOF_ITEM_COUNT = 3;

export type BuildingSize = {
  widthPx: number;
  findFloorPixelSize(roomWidthPx: number, seatCount: number): number;
};

export type Building = {
  element: HTMLElement;
  projectName: string;
  show(teamInfo: TeamInfo, project: Project, openGoal: GoalView | undefined): void;
  listSeatCounts(): number[];
  fit(size: BuildingSize, canMove: boolean): void;
  settle(): void;
  findOpenFloor(): HTMLElement | null;
};

export function createBuilding(
  projectName: string,
  startIdea: ((projectName: string) => void) | undefined,
): Building {
  const roof = createElement('canvas', { className: 'building-roof', ariaHidden: 'true' });
  const lobby = createElement('canvas', { className: 'building-lobby', ariaHidden: 'true' });
  const floorList = createElement('ul', { className: 'building-floors' });
  const element = createElement(
    'article',
    { className: 'building', ariaLabel: `Project ${projectName}` },
    roof,
    floorList,
    lobby,
  );
  const roofBrush = createBrush(roof);
  const lobbyBrush = createBrush(lobby);
  const floors = new Map<string, Floor>();
  let freeFloorNumber = 0;
  let shownTeamInfo: TeamInfo | null = null;
  let members: TeamMember[] = [];

  return {
    element,
    projectName,
    listSeatCounts: () => [...floors.values()].map((floor) => floor.countSeats()),
    settle: () => floors.forEach((floor) => floor.settle()),
    findOpenFloor: () => floorList.querySelector<HTMLElement>('[data-open="true"]'),

    show(teamInfo, { goalsOldestFirst }, openGoal) {
      if (teamInfo !== shownTeamInfo) members = listMembers(teamInfo, projectName);
      shownTeamInfo = teamInfo;
      for (const [index, goal] of goalsOldestFirst.entries()) {
        const floor = floors.get(goal.id) ?? addFloor(goal.id, index + 1, createGoalPlate(goal.id));
        floor.show(members, goal, goal.id === openGoal?.id);
      }
      showFreeFloor(goalsOldestFirst.length + 1, !openGoal);
    },

    fit({ widthPx, findFloorPixelSize }, canMove) {
      const artWidth = Math.ceil(widthPx / EXTERIOR_PIXEL_SIZE_PX);
      sizeForScreen(roofBrush, artWidth, ROOF_HEIGHT, EXTERIOR_PIXEL_SIZE_PX);
      sizeForScreen(lobbyBrush, artWidth, LOBBY_HEIGHT, EXTERIOR_PIXEL_SIZE_PX);
      drawRoof(roofBrush, artWidth, chooseRoofItems(projectName, ROOF_ITEM_COUNT));
      drawLobby(lobbyBrush, artWidth);

      const roomWidthPx = widthPx - WALL_PX * 2;
      element.style.width = `${widthPx}px`;
      element.style.setProperty('--wall', `${WALL_PX}px`);
      for (const floor of floors.values()) {
        const pixelSizePx = findFloorPixelSize(roomWidthPx, floor.countSeats());
        floor.fit({ widthPx: roomWidthPx, pixelSizePx }, canMove);
      }
    },
  };

  function addFloor(id: string, floorNumber: number, plate: HTMLElement): Floor {
    const floor = createFloor(floorNumber, plate);
    floors.set(id, floor);
    floorList.prepend(floor.element);
    return floor;
  }

  function showFreeFloor(floorNumber: number, isOpen: boolean): void {
    if (floorNumber !== freeFloorNumber) {
      floors.get(FREE_FLOOR)?.element.remove();
      freeFloorNumber = floorNumber;
      addFloor(FREE_FLOOR, floorNumber, createFreePlate());
    }
    floors.get(FREE_FLOOR)?.show(members, undefined, isOpen);
  }

  function createGoalPlate(goalId: string): HTMLElement {
    return createElement('a', { href: `#${goalId}` });
  }

  function createFreePlate(): HTMLElement {
    if (!startIdea) return createElement('div', {});
    const plate = createElement('button', { type: 'button' });
    plate.addEventListener('click', () => startIdea(projectName));
    return plate;
  }
}
