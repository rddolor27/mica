import type { RoleId } from '../../shared/events.ts';
import { findLocalDay, type AgentState, type GoalView } from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';

type Member = TeamInfo['members'][number];

export type DeskLabel = {
  element: HTMLElement;
  showLabel(state: AgentState): void;
  showFacts(member: Member, goal: GoalView | undefined): void;
};

export function createDeskLabel(roleId: RoleId): DeskLabel {
  const name = createElement('span', { className: 'office-name' });
  const detail = createElement('span', { className: 'office-detail' });
  const plate = createElement('span', { className: 'office-plate' }, name, detail);
  const button = createElement('button', { type: 'button', className: 'office-desk' }, plate);
  const facts = createElement('dl', {});
  const heading = createElement('h2', {});
  const card = createElement(
    'div',
    { id: `office-card-${roleId}`, className: 'office-card', popover: 'auto', role: 'group' },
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
      name.textContent = member.title;
      heading.textContent = member.title;
      card.ariaLabel = `About ${member.title}`;
      facts.replaceChildren(
        ...createFact('Model', member.modelLabel ?? 'None. Choose one in Settings.'),
        ...createFact('Now', goal ? goal.agents[roleId].detail : 'Resting. No idea needs work.'),
        ...(goal ? createFact('Since', formatTime(new Date(goal.agentsSince[roleId]))) : []),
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
