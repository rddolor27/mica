import { formatUsd, type GoalView } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  formatShare,
  formatTokens,
  listTokenRecords,
  type TokenRecord,
} from '../../shared/tokenUsage.ts';
import { copyText, createElement, findElement } from '../dom.ts';
import { createDayChart } from './dayChart.ts';
import { createPlanLimitList } from './planLimitList.ts';
import {
  BY_MODEL,
  chooseRecords,
  formatExactly,
  GROUPINGS,
  groupRecords,
  LAST_7_DAYS,
  listDays,
  type ModelLabels,
  PERIODS,
  type UsageGroup,
} from './usageParts.ts';
import { describeUncounted, summarizeUsage, writeUsageAsText } from './usageSummary.ts';

const INTRODUCTION =
  'A token is about three quarters of a word. Work through a plan or a model on this computer costs $0 here, but it uses tokens too.';

type UsagePage = {
  showWorkOf(goals: GoalView[], modelLabels: ModelLabels): void;
  hide(): void;
};

export function createUsagePage(openIdea: (goalId: string) => void): UsagePage {
  const section = findElement('usage');
  let records: TokenRecord[] = [];
  let labels: ModelLabels = {};
  let period = LAST_7_DAYS;
  let grouping = BY_MODEL;
  let shownKey = '';
  const planLimits = createPlanLimitList();
  const summary = createElement('p', { className: 'usage-summary' });
  const total = createElement('strong', {});
  const tiles = {
    read: createTile('Read'),
    cached: createTile('Read again from cache'),
    written: createTile('Written'),
    answers: createTile('Answers'),
    cost: createTile('Cost'),
  };
  const uncounted = createElement('p', { className: 'quiet' });
  const chart = createDayChart();
  const list = createElement('ul', { className: 'usage-list' });
  const details = createElement(
    'div',
    {},
    chart.element,
    createChoice('List', GROUPINGS, grouping, (chosen) => {
      grouping = chosen;
      show();
    }),
    list,
  );
  const numbers = createElement(
    'div',
    {},
    summary,
    createElement(
      'div',
      { className: 'usage-totals' },
      createElement('p', { className: 'usage-total' }, total, ' tokens'),
      createElement('dl', {}, ...Object.values(tiles).map(({ element }) => element)),
    ),
    uncounted,
    details,
  );
  const empty = createElement('p', {
    className: 'usage-empty',
    textContent: 'No model used tokens in this time.',
  });
  const copyResult = createElement('p', { className: 'usage-copied', role: 'status' });
  const copyButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy summary',
  });
  copyButton.addEventListener('click', async () => {
    copyResult.textContent = await copyText(writeUsageAsText(records, labels, period, new Date()));
  });
  section.append(
    createElement(
      'div',
      { className: 'usage-page' },
      createElement(
        'header',
        { className: 'usage-head' },
        createElement(
          'div',
          {},
          createElement('h2', { textContent: 'AI usage' }),
          createElement('p', { className: 'quiet', textContent: INTRODUCTION }),
        ),
        copyResult,
        copyButton,
      ),
      createElement(
        'div',
        { className: 'usage-numbers' },
        createChoice('Time', PERIODS, period, (chosen) => {
          period = chosen;
          show();
        }),
        numbers,
        empty,
      ),
      planLimits.element,
    ),
  );
  return {
    showWorkOf(goals, modelLabels) {
      records = listTokenRecords(goals);
      labels = modelLabels;
      show();
      if (!section.hidden) return;
      section.hidden = false;
      section.focus();
      void planLimits.load();
    },
    hide() {
      section.hidden = true;
    },
  };

  function show(): void {
    const today = new Date();
    const key = JSON.stringify([
      records,
      labels,
      period.label,
      grouping.label,
      today.toDateString(),
    ]);
    if (key === shownKey) return;
    shownKey = key;
    copyResult.textContent = '';
    const chosenRecords = chooseRecords(records, period, today);
    empty.hidden = chosenRecords.length > 0;
    numbers.hidden = chosenRecords.length === 0;
    copyButton.disabled = chosenRecords.length === 0;
    if (chosenRecords.length === 0) return;

    const count = addUpTokens(chosenRecords);
    const allTokens = countAllTokens(count);
    const sentences = summarizeUsage(records, labels, period, today);
    summary.hidden = sentences.length === 0;
    summary.textContent = sentences.join(' ');
    details.hidden = allTokens === 0;
    total.textContent = formatTokens(allTokens);
    total.title = formatExactly(allTokens);
    tiles.read.showCount(count.inputTokens + count.cacheWriteTokens);
    tiles.cached.showCount(count.cachedInputTokens);
    tiles.written.showCount(count.outputTokens);
    tiles.answers.showCount(count.answerCount);
    tiles.cost.showText(formatUsd(count.costUsd));
    uncounted.hidden = count.uncountedCount === 0;
    uncounted.textContent = describeUncounted(count.uncountedCount);
    chart.element.hidden = period.dayCount === 1;
    if (period.dayCount !== 1) chart.show(listDays(chosenRecords, period, today));
    showGroups(groupRecords(chosenRecords, grouping, labels));
  }

  function showGroups(groups: UsageGroup[]): void {
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    const focusedId = focused instanceof HTMLElement ? focused.dataset.goalId : undefined;
    list.replaceChildren(...groups.map((group) => createGroupRow(group, openIdea)));
    if (focusedId === undefined) return;
    [...list.querySelectorAll('button')]
      .find(({ dataset }) => dataset.goalId === focusedId)
      ?.focus({ preventScroll: true });
  }
}

function createChoice<T extends { label: string }>(
  name: string,
  options: T[],
  first: T,
  choose: (option: T) => void,
): HTMLElement {
  const buttons = options.map((option) => {
    const button = createElement('button', {
      type: 'button',
      ariaPressed: String(option === first),
      textContent: option.label,
    });
    button.addEventListener('click', () => {
      for (const other of buttons) other.ariaPressed = String(other === button);
      choose(option);
    });
    return button;
  });
  return createElement(
    'div',
    { className: 'usage-choice', role: 'group', ariaLabel: name },
    ...buttons,
  );
}

function createTile(name: string) {
  const value = createElement('dd', {});
  const element = createElement('div', {}, createElement('dt', { textContent: name }), value);
  return {
    element,
    showCount(count: number): void {
      value.textContent = formatTokens(count);
      value.title = formatExactly(count);
    },
    showText(text: string): void {
      value.textContent = text;
    },
  };
}

function createGroupRow(
  { id, name, project, tokenCount, share, costUsd }: UsageGroup,
  openIdea: (goalId: string) => void,
): HTMLElement {
  const bar = createElement('span', { className: 'usage-share', ariaHidden: 'true' });
  bar.style.setProperty('--share', `${share * 100}%`);
  const cost = costUsd > 0 ? ` · ${formatUsd(costUsd)}` : '';
  return createElement(
    'li',
    {},
    createElement(
      'div',
      { className: 'usage-name' },
      project === null ? name : createIdeaButton(id, name, openIdea),
      project !== null && createElement('span', { className: 'quiet', textContent: project }),
    ),
    createElement(
      'div',
      { className: 'usage-amount' },
      createElement('strong', {
        textContent: formatTokens(tokenCount),
        title: formatExactly(tokenCount),
      }),
      createElement('span', { className: 'quiet', textContent: `${formatShare(share)}${cost}` }),
    ),
    bar,
  );
}

function createIdeaButton(
  goalId: string,
  title: string,
  openIdea: (goalId: string) => void,
): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    data: { goalId },
    title: 'Open this work',
    textContent: title,
  });
  button.addEventListener('click', () => openIdea(goalId));
  return button;
}
