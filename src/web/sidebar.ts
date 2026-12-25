import { findAgentNumber, nameAgent } from '../shared/agents.ts';
import { readAgentState, type GoalView } from '../shared/goalView.ts';
import type { Project } from '../shared/projects.ts';
import { findMember, listAgentsOnFloor, type TeamMember } from '../shared/teamInfo.ts';
import { createElement, findElement } from './dom.ts';
import { describeStage, findActivityUrgency, findUrgency } from './stages.ts';

const closedProjects = new Set<string>();
let shownListKey = '';
let shownPromptKey = '';

export function showGoalList(projects: Project[], selectedId: string | null): void {
  const key = JSON.stringify([
    selectedId,
    ...projects.flatMap(({ goalsOldestFirst }) =>
      goalsOldestFirst.map((goal) => [goal.id, goal.title, describeStage(goal)]),
    ),
  ]);
  if (key === shownListKey) return;
  shownListKey = key;
  findElement('goal-list').replaceChildren(
    ...projects.toReversed().map((project) =>
      createElement('li', {}, createProjectFolder(project, selectedId)),
    ),
  );
}

export function showPromptList(promptsOldestFirst: GoalView[], selectedId: string | null): void {
  const key = JSON.stringify([
    selectedId,
    ...promptsOldestFirst.map((prompt) => [prompt.id, prompt.title, describeStage(prompt)]),
  ]);
  if (key === shownPromptKey) return;
  shownPromptKey = key;
  findElement('prompt-list').replaceChildren(
    ...promptsOldestFirst
      .map((prompt) => createGoalItem(prompt, prompt.id === selectedId))
      .toReversed(),
  );
}

function createProjectFolder(
  { name, goalsOldestFirst }: Project,
  selectedId: string | null,
): HTMLElement {
  const folder = createElement(
    'details',
    { open: !closedProjects.has(name) },
    createElement('summary', { className: 'project-name', textContent: name }),
    createElement(
      'ul',
      {},
      ...goalsOldestFirst.map((goal) => createGoalItem(goal, goal.id === selectedId)).toReversed(),
    ),
  );
  folder.addEventListener('toggle', () => {
    if (folder.open) closedProjects.delete(name);
    else closedProjects.add(name);
  });
  return folder;
}

function createGoalItem(goal: GoalView, isSelected: boolean): HTMLElement {
  const link = createElement(
    'a',
    { href: `#${goal.id}`, title: goal.title },
    createElement('span', { className: 'goal-title', textContent: goal.title }),
    createElement('span', {
      className: 'goal-stage status-mark',
      data: { urgency: findUrgency(goal) },
      textContent: describeStage(goal),
    }),
  );
  if (isSelected) link.ariaCurrent = 'page';
  return createElement('li', {}, link);
}

export function showTeam(members: TeamMember[], goal: GoalView | undefined): void {
  const agents = listAgentsOnFloor(goal, members).map((agentId) => {
    const state = readAgentState(goal, agentId);
    const member = findMember(members, agentId);
    return createElement(
      'li',
      {},
      createElement('span', {
        className: 'member-title status-mark',
        data: { urgency: findActivityUrgency(state.activity) },
        textContent: nameAgent(agentId),
      }),
      agentId !== 'orchestrator' &&
        findAgentNumber(agentId) === 1 &&
        createElement('span', {
          className: 'member-model',
          textContent: member?.modelLabel ?? 'No model. Choose one in Settings.',
        }),
      createElement('span', { className: 'member-detail', textContent: state.detail }),
    );
  });
  findElement('team-list').replaceChildren(...agents);
}
