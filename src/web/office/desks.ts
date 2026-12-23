import { type AgentId, nameAgent } from '../../shared/agents.ts';
import type { AgentState } from '../../shared/agentStates.ts';
import { findLocalDay, readAgentState, type GoalView } from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';

type Member = TeamInfo['members'][number];

export type DeskLabel = {
  element: HTMLElement;
  showLabel(state: AgentState): void;
  showFacts(member: Member | undefined, goal: GoalView | undefined): void;
};

export function createDeskLabel(agentId: AgentId): DeskLabel {
  const agentName = nameAgent(agentId);
  const name = createElement('span', { className: 'office-name', textContent: agentName });
  const detail = createElement('span', { className: 'office-detail' });
  const plate = createElement('span', { className: 'office-plate' }, name, detail);
  const button = createElement('button', { type: 'button', className: 'office-desk' }, plate);
  const facts = createElement('dl', {});
  const heading = createElement('h2', { textContent: agentName });
  const card = createElement(
    'div',
    {
      id: `office-card-${agentId}`,
      className: 'office-card',
      popover: 'auto',
      role: 'group',
      ariaLabel: `About ${agentName}`,
    },
    heading,
    facts,
  );
  button.popoverTargetElement = card;

  return {
    element: createElement('li', {}, button, card),
    showLabel(state) {
      button.dataset.activity = state.activity;
      if (detail.textContent !== state.detail) detail.textContent = state.detail;
    },
    showFacts(member, goal) {
      const since = goal?.agentsSince[agentId];
      facts.replaceChildren(
        ...createFact('Model', member?.modelLabel ?? 'None. Choose one in Settings.'),
        ...createFact(
          'Now',
          goal ? readAgentState(goal, agentId).detail : 'Resting. No idea needs work.',
        ),
        ...(since ? createFact('Since', formatTime(new Date(since))) : []),
      );
    },
  };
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
