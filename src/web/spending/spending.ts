import {
  addUpDaySpending,
  findGoalSpending,
  findLocalDay,
  formatUsd,
  type GoalView,
  type Spending,
} from '../../shared/goalView.ts';
import type { SpendingLimits } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';

const WARN_AT_SHARE = 0.8;
const REFRESH_INTERVAL_MS = 60_000;

const ideaRow = createSpendingRow('This idea');
const todayRow = createSpendingRow('Today');
const note = createElement('p', { className: 'quiet' });

let showAgain = (): void => {};
setInterval(() => showAgain(), REFRESH_INTERVAL_MS);

export function showSpending(
  limits: SpendingLimits,
  goal: GoalView | undefined,
  goals: GoalView[],
): void {
  showAgain = () => showSpending(limits, goal, goals);
  const container = findElement('spending');
  if (!container.hasChildNodes()) {
    const heading = createElement('h2', { textContent: 'Spending' });
    container.append(heading, ideaRow.element, todayRow.element, note);
  }
  const daySpending = addUpDaySpending(goals, findLocalDay(new Date()));
  const goalSpending = goal && findGoalSpending(goal);
  ideaRow.element.hidden = !goalSpending;
  if (goalSpending) ideaRow.show(goalSpending, limits.perGoalUsd);
  todayRow.show(daySpending, limits.perDayUsd);
  note.textContent = describeSpending(goalSpending ? [goalSpending, daySpending] : [daySpending]);
}

function createSpendingRow(label: string) {
  const amount = createElement('span', { className: 'spending-amount' });
  const spentBar = createElement('span', { className: 'spending-bar-spent' });
  const unconfirmedBar = createElement('span', { className: 'spending-bar-unconfirmed' });
  const warning = createElement('p', { className: 'warning', role: 'status' });
  const element = createElement(
    'div',
    { className: 'spending-row' },
    createElement(
      'p',
      { className: 'spending-line' },
      createElement('span', { className: 'spending-label', textContent: label }),
      amount,
    ),
    createElement('div', { className: 'spending-bar', ariaHidden: 'true' }, spentBar, unconfirmedBar),
    warning,
  );
  return {
    element,
    show({ costUsd, unconfirmedCostUsd }: Spending, limitUsd: number): void {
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

function describeSpending(spendings: Spending[]): string {
  if (spendings.some(({ unconfirmedCostUsd }) => unconfirmedCostUsd > 0)) {
    return 'A stopped or failed step may still cost money. The higher number counts for your limit.';
  }
  return spendings.every(({ costUsd }) => costUsd === 0) ? 'Free so far. Nothing was spent.' : '';
}
