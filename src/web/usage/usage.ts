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
import { createBarChart } from './barChart.ts';
import { createPlanLimitList } from './planLimitList.ts';
import {
  BY_MODEL,
  formatExactly,
  GROUPINGS,
  groupRecords,
  type ModelLabels,
  TOKEN_KINDS,
  type UsageGroup,
} from './usageParts.ts';
import { describeUncounted, summarizeUsage, writeUsageAsText } from './usageSummary.ts';
import {
  chooseRecords,
  findBarSpan,
  findPeriodSpan,
  isSameDay,
  LAST_7_DAYS,
  listBars,
  PERIODS,
  type Period,
  type TimeSpan,
  TODAY,
  type UsageBar,
} from './usageTime.ts';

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
  let opened: { name: string; span: TimeSpan } | null = null;
  let grouping = BY_MODEL;
  let shownKey = '';
  const planLimits = createPlanLimitList();
  const total = createNumberBox('All tokens');
  const kindBoxes = TOKEN_KINDS.map((kind) => ({ kind, box: createNumberBox(kind.label) }));
  const answers = createNumberBox('Answers');
  const cost = createNumberBox('Cost');
  const uncounted = createElement('p', { className: 'quiet' });
  const chart = createBarChart(openBar);
  const summary = createElement('p', { className: 'usage-summary' });
  const summaryBox = createElement(
    'section',
    { className: 'usage-box' },
    createElement('h3', { textContent: 'Summary' }),
    summary,
  );
  const list = createElement('ul', { className: 'usage-list' });
  const listBox = createElement(
    'section',
    { className: 'usage-box' },
    createElement('h3', { textContent: 'Where the tokens went' }),
    createChoice('List', GROUPINGS, grouping, (chosen) => {
      grouping = chosen;
      show();
    }).element,
    list,
  );
  const numbers = createElement(
    'div',
    { className: 'usage-numbers' },
    createElement(
      'dl',
      { className: 'usage-number-boxes' },
      ...[total, ...kindBoxes.map(({ box }) => box), answers, cost].map(({ element }) => element),
    ),
    uncounted,
    createElement('div', { className: 'usage-graph-row' }, chart.element, summaryBox),
    listBox,
  );
  const empty = createElement('p', {
    className: 'usage-box quiet usage-empty',
    textContent: 'No model used tokens in this time.',
  });
  const copyResult = createElement('p', { className: 'usage-copied', role: 'status' });
  const copyButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy summary',
  });
  copyButton.addEventListener('click', async () => {
    copyResult.textContent = await copyText(
      writeUsageAsText(records, labels, findSpan(new Date())),
    );
  });
  const timeChoice = createChoice('Time', PERIODS, period, choosePeriod);
  const openedButton = createElement('button', {
    type: 'button',
    ariaPressed: 'true',
    hidden: true,
  });
  openedButton.addEventListener('click', () => {
    choosePeriod(period);
    timeChoice.element.querySelector<HTMLButtonElement>("[aria-pressed='true']")?.focus();
  });
  timeChoice.element.append(openedButton);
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
      planLimits.element,
      timeChoice.element,
      numbers,
      empty,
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

  function findSpan(today: Date): TimeSpan {
    return opened?.span ?? findPeriodSpan(period, records, today);
  }

  function choosePeriod(chosen: Period): void {
    period = chosen;
    opened = null;
    openedButton.hidden = true;
    timeChoice.press(chosen);
    show();
  }

  function openBar(bar: UsageBar): void {
    if (isSameDay(bar.firstDay, new Date())) return choosePeriod(TODAY);
    opened = { name: bar.name, span: findBarSpan(bar) };
    openedButton.textContent = `${bar.name} ×`;
    openedButton.title = `Back to ${period.label}`;
    openedButton.hidden = false;
    timeChoice.press(null);
    show();
  }

  function show(): void {
    const today = new Date();
    const span = findSpan(today);
    const key = JSON.stringify([records, labels, span, grouping.label]);
    if (key === shownKey) return;
    shownKey = key;
    copyResult.textContent = '';
    const chosenRecords = chooseRecords(records, span);
    empty.hidden = chosenRecords.length > 0;
    numbers.hidden = chosenRecords.length === 0;
    copyButton.disabled = chosenRecords.length === 0;
    if (chosenRecords.length === 0) return;

    const count = addUpTokens(chosenRecords);
    const allTokens = countAllTokens(count);
    const sentences = summarizeUsage(records, labels, span);
    summaryBox.hidden = sentences.length === 0;
    summary.textContent = sentences.join(' ');
    listBox.hidden = allTokens === 0;
    total.showCount(allTokens);
    for (const { kind, box } of kindBoxes) box.showCount(kind.countTokens(count));
    answers.showCount(count.answerCount);
    cost.showText(formatUsd(count.costUsd));
    uncounted.hidden = count.uncountedCount === 0;
    uncounted.textContent = describeUncounted(count.uncountedCount);
    chart.element.hidden = allTokens === 0;
    if (allTokens > 0) chart.show(listBars(chosenRecords, span, today), opened?.name ?? null);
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
) {
  const buttons = options.map((option) => {
    const button = createElement('button', {
      type: 'button',
      ariaPressed: String(option === first),
      textContent: option.label,
    });
    button.addEventListener('click', () => {
      press(option);
      choose(option);
    });
    return button;
  });
  const element = createElement(
    'div',
    { className: 'usage-choice', role: 'group', ariaLabel: name },
    ...buttons,
  );
  return { element, press };

  function press(pressed: T | null): void {
    buttons.forEach((button, index) => {
      button.ariaPressed = String(options[index] === pressed);
    });
  }
}

function createNumberBox(name: string) {
  const value = createElement('dd', { className: 'usage-number' });
  const element = createElement(
    'div',
    { className: 'usage-box' },
    createElement('dt', { textContent: name }),
    value,
  );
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
