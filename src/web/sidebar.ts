import {
  hasStoppedByItself,
  isAtSpendingLimit,
  needsOwner,
  RESTING,
  type GoalView,
  type Stage,
} from '../shared/goalView.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { countOf, createElement, findElement } from './dom.ts';

const STAGE_LABELS: Record<Stage, string> = {
  working: 'Working',
  needsAnswers: 'Needs your answers',
  needsApproval: 'Needs your approval',
  approved: 'Requirements approved',
  needsPlanApproval: 'Needs your approval',
  planned: 'Plan approved',
  paused: 'Paused',
};

export function showGoalList(goals: GoalView[], selectedId: string | null): void {
  findElement('goal-list').replaceChildren(
    ...goals.map((goal) => {
      const link = createElement(
        'a',
        {
          href: `#${goal.id}`,
          title: goal.title,
          data: { waiting: String(needsOwner(goal)), stopped: String(hasStoppedByItself(goal)) },
        },
        createElement('span', { className: 'goal-title', textContent: goal.title }),
        createElement('span', { className: 'goal-stage', textContent: describeStage(goal) }),
      );
      if (goal.id === selectedId) link.ariaCurrent = 'page';
      return createElement('li', {}, link);
    }),
  );
}

function describeStage(goal: GoalView): string {
  if (isAtSpendingLimit(goal)) return 'At a spending limit';
  return hasStoppedByItself(goal) ? 'Had a problem' : STAGE_LABELS[goal.stage];
}

export function showTeam(teamInfo: TeamInfo, goal: GoalView | undefined): void {
  const members = teamInfo.members.map(({ id, title, modelLabel }) => {
    const state = goal?.agents[id] ?? RESTING;
    return createElement(
      'li',
      { data: { activity: state.activity } },
      createElement('span', { className: 'member-title', textContent: title }),
      createElement('span', {
        className: 'member-model',
        textContent: modelLabel ?? 'No model. Choose one in Settings.',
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
  findElement('team-list').replaceChildren(...members, ...(cost ? [cost] : []));
}
