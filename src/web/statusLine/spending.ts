import {
  addUpDaySpending,
  findGoalSpending,
  findLocalDay,
  findWorkSection,
  formatUsd,
  type GoalView,
  type Spending,
  type WorkSection,
} from '../../shared/goalView.ts';
import type { SpendingLimits } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';

const WARN_AT_SHARE = 0.8;
const WORK_NAMES: Record<WorkSection, string> = {
  chat: 'This chat',
  session: 'This session',
  team: 'This idea',
};

const ideaRow = createSpendingRow();
const todayRow = createSpendingRow();
const note = createElement('span', { className: 'spending-note' });

export function showSpending(
  limits: SpendingLimits,
  goal: GoalView | undefined,
  goals: GoalView[],
): void {
  const container = findElement('spending');
  if (!container.hasChildNodes()) {
    container.append(note, ideaRow.element, todayRow.element);
  }
  const daySpending = addUpDaySpending(goals, findLocalDay(new Date()));
  const goalSpending = goal && findGoalSpending(goal);
  ideaRow.element.hidden = !goalSpending;
  if (goalSpending) {
    ideaRow.show(WORK_NAMES[findWorkSection(goal)], goalSpending, limits.perGoalUsd);
  }
  todayRow.show('Today', daySpending, limits.perDayUsd);
  const noteText = describeUnconfirmed(goalSpending ? [goalSpending, daySpending] : [daySpending]);
  note.textContent = noteText;
  note.title = noteText;
}

function createSpendingRow() {
  const name = createElement('span', { className: 'spending-label' });
  const amount = createElement('span', { className: 'spending-amount' });
  const spentBar = createElement('span', { className: 'spending-bar-spent' });
  const unconfirmedBar = createElement('span', { className: 'spending-bar-unconfirmed' });
  const warning = createElement('span', { className: 'warning', role: 'status' });
  const element = createElement(
    'div',
    { className: 'spending-row' },
    name,
    amount,
    createElement('div', { className: 'spending-bar', ariaHidden: 'true' }, spentBar, unconfirmedBar),
    warning,
  );
  return {
    element,
    show(label: string, { costUsd, unconfirmedCostUsd }: Spending, limitUsd: number): void {
      name.textContent = label;
      const highestCostUsd = costUsd + unconfirmedCostUsd;
      const range = unconfirmedCostUsd > 0 ? ` to ${formatUsd(highestCostUsd)}` : '';
      const warningText = describeUsedShare(highestCostUsd / limitUsd);
      amount.textContent = `${formatUsd(costUsd)}${range} of ${formatUsd(limitUsd)}`;
      spentBar.style.width = `${(costUsd / limitUsd) * 100}%`;
      unconfirmedBar.style.width = `${(unconfirmedCostUsd / limitUsd) * 100}%`;
      element.dataset.nearLimit = String(warningText !== '');
      if (warning.textContent !== warningText) warning.textContent = warningText;
    },
  };
}

function describeUsedShare(usedShare: number): string {
  if (usedShare >= 1) return 'This limit is used up.';
  return usedShare >= WARN_AT_SHARE ? '80% or more of this limit is used.' : '';
}

function describeUnconfirmed(spendings: Spending[]): string {
  return spendings.some(({ unconfirmedCostUsd }) => unconfirmedCostUsd > 0)
    ? 'A stopped or failed step may still cost money. The higher number counts for your limit.'
    : '';
}
