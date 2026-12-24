import type { GoalView } from '../../shared/goalView.ts';
import type { WorkTask } from '../../shared/work.ts';
import { SIGNAL, type RoomColours } from './colours.ts';
import { drawFramedBox, drawSprite, fill, type Brush, type Sprite } from './pixels.ts';

export type TaskProgress = 'waiting' | 'working' | 'needsOwner' | 'problem' | 'written' | 'done';

export const BOARD_WIDTH = 64;

const BOARD_TOP = 5;
const BOARD_HEIGHT = 26;
const CELL_PITCH = 9;
const ROW_PITCH = 7;
const CELLS_IN_ROW = 6;

const CELL: Sprite = [
  '...x...',
  '.xxxxx.',
  'xxxxxxx',
  'xxxxxxx',
  'xxxxxxx',
  '.xxxxx.',
  '...x...',
];

const EMPTY_CELL: Sprite = [
  '...x...',
  '.xx.xx.',
  'x.....x',
  'x.....x',
  'x.....x',
  '.xx.xx.',
  '...x...',
];

const MICA_MARK: Sprite = [
  'xx.........xx',
  'xxxx.....xxxx',
  'xxxxxx.xxxxxx',
  'xxx.xxxxx.xxx',
  'xxx...x...xxx',
  '.............',
  'yyy.......yyy',
  'yyy.......yyy',
  '.............',
  'zzz.......zzz',
  'zzz.......zzz',
];

export function listTaskProgress(goal: GoalView | undefined): TaskProgress[] {
  if (goal?.work) {
    return goal.work
      .filter(({ doer }) => doer !== 'nobody')
      .map((workTask) => findTaskProgress(goal, workTask));
  }
  return goal?.plan?.tasks.map(() => 'waiting' as const) ?? [];
}

export function drawTaskBoard(
  brush: Brush,
  left: number,
  tasks: TaskProgress[],
  colours: RoomColours,
  isBright: boolean,
): void {
  fill(brush, colours.floorShade, left + 1, BOARD_TOP + 1, BOARD_WIDTH, BOARD_HEIGHT);
  const { outline, metalDark } = colours;
  drawFramedBox(brush, outline, metalDark, left, BOARD_TOP, BOARD_WIDTH, BOARD_HEIGHT);
  fill(brush, colours.screenOff, left + 2, BOARD_TOP + 2, BOARD_WIDTH - 4, BOARD_HEIGHT - 4);
  if (tasks.length === 0) return drawEmptyBoard(brush, left, colours);
  const rowCount = Math.ceil(tasks.length / CELLS_IN_ROW);
  const firstTop = BOARD_TOP + 2 + Math.floor((BOARD_HEIGHT - 4 - rowCount * ROW_PITCH) / 2);
  for (const [index, progress] of tasks.entries()) {
    const row = Math.floor(index / CELLS_IN_ROW);
    const cellLeft = left + 4 + (index % CELLS_IN_ROW) * CELL_PITCH + (row % 2) * 4;
    drawCell(brush, cellLeft, firstTop + row * ROW_PITCH, progress, isBright);
  }
}

function findTaskProgress(goal: GoalView, workTask: WorkTask): TaskProgress {
  const { task, document, isAccepted, hasFailed } = workTask;
  if (hasFailed) return 'problem';
  if (goal.waitingTaskId === task.id) return 'needsOwner';
  if (goal.openRuns.some(({ planTaskId }) => planTaskId === task.id)) return 'working';
  if (isAccepted) return 'done';
  return document ? 'written' : 'waiting';
}

function drawCell(
  brush: Brush,
  left: number,
  top: number,
  progress: TaskProgress,
  isBright: boolean,
): void {
  switch (progress) {
    case 'waiting':
      return drawSprite(brush, EMPTY_CELL, { x: SIGNAL.screenTextQuiet }, left, top);
    case 'working':
      drawSprite(brush, CELL, { x: isBright ? SIGNAL.good : SIGNAL.goodShade }, left, top);
      return drawSprite(brush, EMPTY_CELL, { x: SIGNAL.attention }, left, top);
    case 'needsOwner':
      return drawSprite(brush, CELL, { x: isBright ? SIGNAL.light : SIGNAL.attention }, left, top);
    case 'problem':
      return drawSprite(brush, CELL, { x: SIGNAL.problem }, left, top);
    case 'written':
      return drawSprite(brush, CELL, { x: SIGNAL.goodShade }, left, top);
    case 'done':
      return drawSprite(brush, CELL, { x: SIGNAL.attention }, left, top);
  }
}

function drawEmptyBoard(brush: Brush, left: number, { screenGlint }: RoomColours): void {
  const colours = { x: SIGNAL.goodShade, y: SIGNAL.screenTextQuiet, z: screenGlint };
  drawSprite(brush, MICA_MARK, colours, left + BOARD_WIDTH / 2 - 7, BOARD_TOP + 7);
}
