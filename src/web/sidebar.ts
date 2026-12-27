import { type AgentId, findAgentNumber, isOwnAgent, nameAgent } from '../shared/agents.ts';
import { readAgentState, type GoalView } from '../shared/goalView.ts';
import type { Project } from '../shared/projects.ts';
import { findMember, listAgentsOnFloor, type TeamMember } from '../shared/teamInfo.ts';
import { createElement, findElement } from './dom.ts';
import { describeStage, findActivityUrgency, findUrgency } from './stages.ts';

const closedProjects = new Set<string>();
const shownListKeys = new Map<string, string>();

export function showGoalList(
  listId: 'goal-list' | 'session-list',
  projects: Project[],
  selectedId: string | null,
): void {
  const key = JSON.stringify([
    selectedId,
    ...projects.flatMap(({ goalsOldestFirst }) =>
      goalsOldestFirst.map((goal) => [goal.id, goal.title, describeStage(goal)]),
    ),
  ]);
  if (key === shownListKeys.get(listId)) return;
  shownListKeys.set(listId, key);
  findElement(listId).replaceChildren(
    ...projects.toReversed().map((project) =>
      createElement('li', {}, createProjectFolder(project, selectedId)),
    ),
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
  const agentIds = listAgentsOnFloor(goal, members);
  const withoutLead = agentIds.filter((agentId) => !findLeadId(agentId));
  findElement('team-list').replaceChildren(...withoutLead.map(createAgentItem));

  function findLeadId(agentId: AgentId): AgentId | undefined {
    const superior = findMember(members, agentId)?.reportsTo;
    return agentIds.find((id) => isOwnAgent(id) && id === superior);
  }

  function createAgentItem(agentId: AgentId): HTMLElement {
    const state = readAgentState(goal, agentId);
    const team = agentIds.filter((id) => findLeadId(id) === agentId);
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
          textContent:
            findMember(members, agentId)?.modelLabel ?? 'No model. Choose one in Settings.',
        }),
      createElement('span', { className: 'member-detail', textContent: state.detail }),
      team.length > 0 && createElement('ul', {}, ...team.map(createAgentItem)),
    );
  }
}
