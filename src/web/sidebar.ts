import { findAgentNumber, findRoleId, nameAgent } from '../shared/agents.ts';
import { listAgentsInOffice, readAgentState, type GoalView } from '../shared/goalView.ts';
import type { Project } from '../shared/projects.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { countOf, createElement, findElement } from './dom.ts';
import { describeStage, findUrgency } from './stages.ts';

let shownListKey = '';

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
    ...projects.toReversed().map(({ name, goalsOldestFirst }) =>
      createElement(
        'li',
        {},
        createElement('h2', { className: 'project-name', textContent: name }),
        createElement(
          'ul',
          {},
          ...goalsOldestFirst
            .map((goal, index) => createGoalItem(goal, index + 1, goal.id === selectedId))
            .toReversed(),
        ),
      ),
    ),
  );
}

function createGoalItem(goal: GoalView, floorNumber: number, isSelected: boolean): HTMLElement {
  const link = createElement(
    'a',
    { href: `#${goal.id}`, title: goal.title, data: { urgency: findUrgency(goal) } },
    createElement('span', { className: 'goal-title', textContent: goal.title }),
    createElement('span', {
      className: 'goal-stage',
      textContent: `Floor ${floorNumber}: ${describeStage(goal)}`,
    }),
  );
  if (isSelected) link.ariaCurrent = 'page';
  return createElement('li', {}, link);
}

export function showTeam(teamInfo: TeamInfo, goal: GoalView | undefined): void {
  const agents = listAgentsInOffice(goal).map((agentId) => {
    const state = readAgentState(goal, agentId);
    const member = teamInfo.members.find(({ id }) => id === findRoleId(agentId));
    return createElement(
      'li',
      { data: { activity: state.activity } },
      createElement('span', { className: 'member-title', textContent: nameAgent(agentId) }),
      findAgentNumber(agentId) === 1 &&
        createElement('span', {
          className: 'member-model',
          textContent: member?.modelLabel ?? 'No model. Choose one in Settings.',
        }),
      createElement('span', { className: 'member-detail', textContent: state.detail }),
    );
  });
  const cost = goal
    ? createElement('li', {
        className: 'cost',
        textContent: countOf(goal.modelCallCount, 'model call'),
      })
    : null;
  findElement('team-list').replaceChildren(...agents, ...(cost ? [cost] : []));
}
