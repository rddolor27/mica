import type { AgentId } from '../../shared/agents.ts';
import type { GoalView } from '../../shared/goalView.ts';
import type { Project } from '../../shared/projects.ts';
import {
  listMembers,
  listSampleMembers,
  type TeamInfo,
  type TeamMember,
} from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { chooseRoofItems } from './buildingLooks.ts';
import { LOBBY_HEIGHT, ROOF_HEIGHT, drawLobby, drawRoof } from './exteriorArt.ts';
import { createFloor, type Floor } from './floor.ts';
import { createBrush, sizeForArt } from './pixels.ts';
import { chooseColumns, measureRoomWidth } from './roomPlan.ts';
import { chooseTheme } from './themes.ts';

const FREE_FLOOR = 'free';
const WALL_WIDTH = 4;
const ROOF_ITEM_WIDTH = 96;

export type Building = {
  element: HTMLElement;
  projectName: string;
  show(teamInfo: TeamInfo, project: Project, openGoal: GoalView | undefined): void;
  measureWidth(): number;
  setMotion(canMove: boolean): void;
  settle(): void;
  findOpenFloor(): HTMLElement | undefined;
  findOpenDesk(agentId: AgentId): HTMLElement | undefined;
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
  element.style.setProperty('--wall-width', String(WALL_WIDTH));
  const roofBrush = createBrush(roof);
  const lobbyBrush = createBrush(lobby);
  const floors = new Map<string, Floor>();
  let freeFloorNumber = 0;
  let shownTeamInfo: TeamInfo | null = null;
  let members: TeamMember[] = [];
  let sampleMembers: TeamMember[] = [];
  let openFloorId = FREE_FLOOR;
  let columns = 0;
  let canMove = false;

  return {
    element,
    projectName,
    measureWidth: () => measureRoomWidth(columns) + WALL_WIDTH * 2,
    settle: () => floors.forEach((floor) => floor.settle()),
    findOpenFloor: () => floors.get(openFloorId)?.element,
    findOpenDesk: (agentId) => floors.get(openFloorId)?.findDesk(agentId),

    show(teamInfo, { goalsOldestFirst }, openGoal) {
      if (teamInfo !== shownTeamInfo) {
        members = listMembers(teamInfo, projectName);
        sampleMembers = listSampleMembers(teamInfo, projectName);
        shownTeamInfo = teamInfo;
      }
      openFloorId = openGoal?.id ?? FREE_FLOOR;
      for (const [index, goal] of goalsOldestFirst.entries()) {
        const floor = floors.get(goal.id) ?? addFloor(goal.id, index + 1, createGoalPlate(goal.id));
        floor.show(goal.isSample ? sampleMembers : members, goal, goal.id === openGoal?.id);
      }
      showFreeFloor(goalsOldestFirst.length + 1, !openGoal);
      arrangeFloors();
    },

    setMotion(newCanMove) {
      canMove = newCanMove;
      floors.forEach((floor) => floor.setMotion(canMove));
    },
  };

  function arrangeFloors(): void {
    const allFloors = [...floors.values()];
    const wantedColumns = chooseColumns(Math.max(...allFloors.map((floor) => floor.countSeats())));
    for (const floor of allFloors) floor.arrange(wantedColumns);
    if (wantedColumns === columns) return;
    columns = wantedColumns;
    const width = measureRoomWidth(columns) + WALL_WIDTH * 2;
    sizeForArt(roofBrush, width, ROOF_HEIGHT);
    sizeForArt(lobbyBrush, width, LOBBY_HEIGHT);
    drawRoof(roofBrush, width, chooseRoofItems(projectName, Math.floor(width / ROOF_ITEM_WIDTH)));
    drawLobby(lobbyBrush, width);
  }

  function addFloor(id: string, floorNumber: number, plate: HTMLElement): Floor {
    const floor = createFloor(floorNumber, plate, chooseTheme(projectName, floorNumber));
    floor.setMotion(canMove);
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
    return createElement('a', { href: `#${goalId}`, draggable: false });
  }

  function createFreePlate(): HTMLElement {
    if (!startIdea) return createElement('div', {});
    const plate = createElement('button', { type: 'button' });
    plate.addEventListener('click', () => startIdea(projectName));
    return plate;
  }
}
