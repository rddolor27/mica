import type { RoleId } from '../../shared/events.ts';
import type { AgentState, GoalView } from '../../shared/goalView.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import { createElement } from '../dom.ts';
import { hasJustStarted } from './cast.ts';

type Member = TeamInfo['members'][number];

type Sighting = { state: AgentState | null; seenAt: Date | null };

export type DeskLabel = {
  element: HTMLElement;
  showLabel(state: AgentState): void;
  showFacts(member: Member, goal: GoalView | undefined, isSameGoal: boolean): void;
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
  let sighting: Sighting = { state: null, seenAt: null };

  return {
    element: createElement('li', {}, button, card),
    showLabel(state) {
      button.dataset.activity = state.activity;
      if (detail.textContent !== state.detail) detail.textContent = state.detail;
    },
    showFacts(member, goal, isSameGoal) {
      sighting = updateSighting(sighting, goal, roleId, isSameGoal);
      name.textContent = member.title;
      heading.textContent = member.title;
      card.ariaLabel = `About ${member.title}`;
      facts.replaceChildren(
        ...createFact('Model', member.modelLabel ?? 'None. Choose one in Settings.'),
        ...createFact('Now', goal ? goal.agents[roleId].detail : 'Resting. No idea is open.'),
        ...(goal ? createFact('Since', describeSighting(sighting)) : []),
      );
    },
  };
}

function updateSighting(
  previous: Sighting,
  goal: GoalView | undefined,
  roleId: RoleId,
  isSameGoal: boolean,
): Sighting {
  if (!goal) return { state: null, seenAt: null };
  const state = goal.agents[roleId];
  if (isSameGoal && state === previous.state) return previous;
  return { state, seenAt: isSameGoal || hasJustStarted(goal) ? new Date() : null };
}

function describeSighting({ seenAt }: Sighting): string {
  return seenAt ? seenAt.toLocaleTimeString('en-GB') : 'Before you opened this page';
}

function createFact(term: string, description: string): HTMLElement[] {
  return [
    createElement('dt', { textContent: term }),
    createElement('dd', { textContent: description }),
  ];
}
