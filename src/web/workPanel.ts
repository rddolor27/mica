import { nameAgent } from '../shared/agents.ts';
import { readTextBlocks, type TextBlock } from '../shared/documentText.ts';
import type { TaskDocument } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { findWorkTask, isFinished, isReady, type WorkTask } from '../shared/work.ts';
import { copyText, createElement } from './dom.ts';
import { createFindingList, createList, createSection } from './pageParts.ts';

const COPIED_NOTICE_MS = 2_000;

type TaskState = {
  look: 'waiting' | 'working' | 'needsOwner' | 'problem' | 'finished' | 'leftOut';
  label: string;
};

type ShownTask = { key: string; element: HTMLDetailsElement };

export type WorkPanel = {
  element: HTMLElement;
  showWork(goal: GoalView, work: WorkTask[]): void;
};

export function createWorkPanel(): WorkPanel {
  const progress = createElement('p', { className: 'quiet' });
  const list = createElement('div', { className: 'work-tasks' });
  const shownTasks = new Map<string, ShownTask>();
  return {
    element: createElement(
      'section',
      { className: 'panel-part' },
      progress,
      createElement('h2', { textContent: 'The documents' }),
      list,
    ),
    showWork(goal, work) {
      const finishedCount = work.filter(isFinished).length;
      progress.textContent = `${finishedCount} of ${work.length} tasks are finished or left out.`;
      for (const workTask of work) {
        const { id } = workTask.task;
        const state = findTaskState(goal, workTask, work);
        const { version, findings, openCorrection } = workTask;
        const key = JSON.stringify([state, version, findings, openCorrection]);
        const shown = shownTasks.get(id);
        if (shown?.key === key) continue;
        const hadFocus = shown?.element.contains(document.activeElement);
        const element = createTask(goal.id, workTask, state);
        element.open = state.look === 'needsOwner' || shown?.element.open === true;
        if (shown) shown.element.replaceWith(element);
        else list.append(element);
        if (hadFocus) element.querySelector('summary')?.focus({ preventScroll: true });
        shownTasks.set(id, { key, element });
      }
    },
  };
}

function findTaskState(goal: GoalView, workTask: WorkTask, work: WorkTask[]): TaskState {
  const { task, doer, document, findings, hasFailed } = workTask;
  const run = goal.openRuns.find(({ planTaskId }) => planTaskId === task.id);
  if (run) {
    const activity = run.taskKind === 'checkDocument' ? 'checks it' : 'works on it';
    return { look: 'working', label: `${nameAgent(run.agentId)} ${activity}` };
  }
  if (goal.waitingTaskId === task.id) return { look: 'needsOwner', label: 'Needs you' };
  if (doer === 'nobody') return { look: 'leftOut', label: 'Left out' };
  if (hasFailed) return { look: 'problem', label: 'Had a problem' };
  if (isFinished(workTask)) {
    const hasProblems = findings !== null && findings.length > 0;
    return {
      look: 'finished',
      label: hasProblems ? 'Finished, with problems that you accepted' : 'Finished',
    };
  }
  if (isReady(workTask, work)) {
    return { look: 'waiting', label: document ? 'Not finished yet' : 'Ready to start' };
  }
  const earlierIds = task.waitsFor.filter((id) => !isFinished(findWorkTask(work, id)));
  return { look: 'waiting', label: `Waits for ${earlierIds.join(', ')}` };
}

function createTask(
  goalId: string,
  { task, document, version, authorId, findings, openCorrection }: WorkTask,
  { look, label }: TaskState,
): HTMLDetailsElement {
  return createElement(
    'details',
    { className: 'work-task', data: { look } },
    createElement(
      'summary',
      {},
      createElement('span', { className: 'requirement-id', textContent: task.id }),
      document?.title ?? task.title,
      createElement('span', { className: 'work-task-state', textContent: label }),
    ),
    ...(openCorrection === null
      ? []
      : createSection('You want this changed', createElement('p', { textContent: openCorrection }))),
    ...(findings && findings.length > 0
      ? createSection('What QA found', createFindingList(findings))
      : []),
    ...(document
      ? createDocument(
          document,
          `Version ${version}, by ${authorId ? nameAgent(authorId) : 'you'}.`,
          `/api/goals/${goalId}/word/${task.id}`,
        )
      : [createElement('p', { className: 'quiet', textContent: `Result: ${task.result}` })]),
  );
}

function createDocument(
  taskDocument: TaskDocument,
  origin: string,
  wordFileUrl: string,
): HTMLElement[] {
  const { summary, sections, openPoints } = taskDocument;
  return [
    createElement(
      'div',
      { className: 'work-bar' },
      createElement('p', { className: 'quiet', textContent: origin }),
      createElement(
        'div',
        { className: 'button-row' },
        createCopyButton(taskDocument),
        createElement('a', {
          className: 'button',
          href: wordFileUrl,
          download: '',
          textContent: 'Save as Word',
        }),
      ),
    ),
    createElement('p', { textContent: summary }),
    ...sections.flatMap(({ heading, text }) =>
      createSection(heading, createElement(
        'div',
        { className: 'document-text' },
        ...readTextBlocks(text).map(createTextBlock),
      )),
    ),
    ...createSection('Still open', createList(openPoints, 'Nothing is open.')),
  ];
}

function createTextBlock(block: TextBlock): HTMLElement {
  switch (block.kind) {
    case 'paragraph':
      return createElement('p', { textContent: block.text });
    case 'list':
      return createList(block.items, '');
    case 'table':
      return createTable(block.header, block.rows);
  }
}

function createTable(header: string[], rows: string[][]): HTMLElement {
  return createElement(
    'div',
    { className: 'document-table' },
    createElement(
      'table',
      {},
      createElement('thead', {}, createTableRow('th', header)),
      createElement('tbody', {}, ...rows.map((row) => createTableRow('td', row))),
    ),
  );
}

function createTableRow(cellTag: 'th' | 'td', cells: string[]): HTMLElement {
  return createElement(
    'tr',
    {},
    ...cells.map((cell) => createElement(cellTag, { textContent: cell })),
  );
}

function createCopyButton(taskDocument: TaskDocument): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy',
  });
  button.addEventListener('click', async () => {
    button.textContent = await copyText(writeAsText(taskDocument));
    setTimeout(() => {
      button.textContent = 'Copy';
    }, COPIED_NOTICE_MS);
  });
  return button;
}

function writeAsText({ title, summary, sections, openPoints }: TaskDocument): string {
  const openPart = openPoints.length > 0 ? [`Still open\n${openPoints.map((point) => `- ${point}`).join('\n')}`] : [];
  return [
    title,
    summary,
    ...sections.map(({ heading, text }) => `${heading}\n${text}`),
    ...openPart,
  ].join('\n\n');
}
