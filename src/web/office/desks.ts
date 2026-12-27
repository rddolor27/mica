import { type AgentId, nameAgent, nameSuperior } from '../../shared/agents.ts';
import type { AgentState } from '../../shared/agentStates.ts';
import { findLocalDay, readAgentState, type GoalView } from '../../shared/goalView.ts';
import type { TeamMember } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { BAY_WIDTH, LABEL_TOP, type Seat } from './roomPlan.ts';

const PICTURE_TOP = 42;
const GAP = 2;

export type DeskLabel = {
  element: HTMLElement;
  button: HTMLButtonElement;
  showLabel(state: AgentState): void;
  showFacts(member: TeamMember | undefined, goal: GoalView | undefined): void;
  openCard(besides: HTMLElement): void;
};

export function createDeskLabel(agentId: AgentId, { centre, rowTop }: Seat): DeskLabel {
  const agentName = nameAgent(agentId);
  const name = createElement('span', { className: 'office-name', textContent: agentName });
  const detail = createElement('span', { className: 'office-detail' });
  const taskTitle = createElement('span', { className: 'office-task' });
  const plate = createElement('span', { className: 'office-plate' }, name, detail, taskTitle);
  const button = createElement('button', { type: 'button', className: 'office-desk' }, plate);
  const facts = createElement('dl', {});
  const heading = createElement('h2', { textContent: agentName });
  const card = createElement(
    'div',
    {
      className: 'office-card',
      popover: 'auto',
      role: 'group',
      ariaLabel: `About ${agentName}`,
    },
    heading,
    facts,
  );
  button.popoverTargetElement = card;
  const element = createElement('li', {}, button, card);
  const place = {
    '--left': centre - (BAY_WIDTH - GAP) / 2,
    '--top': rowTop + PICTURE_TOP,
    '--width': BAY_WIDTH - GAP,
    '--picture-height': LABEL_TOP - PICTURE_TOP,
  };
  for (const [name, artPixels] of Object.entries(place)) {
    element.style.setProperty(name, String(artPixels));
  }

  return {
    element,
    button,
    openCard: (besides) => card.showPopover({ source: besides }),
    showLabel(state) {
      button.dataset.activity = state.activity;
      if (detail.textContent !== state.detail) detail.textContent = state.detail;
    },
    showFacts(member, goal) {
      const since = goal?.agentsSince[agentId];
      const title = goal ? findOpenTaskTitle(goal, agentId) : undefined;
      taskTitle.textContent = title ?? '';
      facts.replaceChildren(
        ...(member?.teamName ? createFact('Team', member.teamName) : []),
        ...(member ? createFact('Reports to', nameSuperior(member.reportsTo)) : []),
        ...createFact('Model', member?.modelLabel ?? 'None. Choose one in Settings.'),
        ...createFact(
          'Now',
          goal ? readAgentState(goal, agentId).detail : 'Resting. No idea needs work.',
        ),
        ...(title ? createFact('Task', title) : []),
        ...(since ? createFact('Since', formatTime(new Date(since))) : []),
      );
    },
  };
}

function findOpenTaskTitle(goal: GoalView, agentId: AgentId): string | undefined {
  const openRun = goal.openRuns.find((run) => run.agentId === agentId);
  return goal.work?.find(({ task }) => task.id === openRun?.planTaskId)?.task.title;
}

function formatTime(time: Date): string {
  return findLocalDay(time) === findLocalDay(new Date())
    ? time.toLocaleTimeString('en-GB')
    : time.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

function createFact(term: string, description: string): HTMLElement[] {
  return [
    createElement('dt', { textContent: term }),
    createElement('dd', { textContent: description }),
  ];
}
