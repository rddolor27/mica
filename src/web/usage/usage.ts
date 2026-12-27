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
import { createChoice } from './choice.ts';
import { createModelFilter, type ModelNames } from './modelFilter.ts';
import { createPlanLimitList } from './planLimitList.ts';
import {
  BY_MODEL,
  formatExactly,
  type Grouping,
  GROUPINGS,
  groupRecords,
  TOKEN_KINDS,
  type UsageGroup,
} from './usageParts.ts';
import {
  describeUncounted,
  summarizeUsage,
  type UsageChoice,
  writeUsageAsText,
} from './usageSummary.ts';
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
  showWorkOf(goals: GoalView[], modelNames: ModelNames): void;
  hide(): void;
};

export function createUsagePage(openIdea: (goalId: string) => void): UsagePage {
  const section = findElement('usage');
  let allRecords: TokenRecord[] = [];
  let names: ModelNames = { modelLabels: {}, modelMakers: [] };
  let period = LAST_7_DAYS;
  let opened: { name: string; span: TimeSpan } | null = null;
  let grouping = BY_MODEL;
  let shownKey = '';
  const planLimits = createPlanLimitList();
  const modelFilter = createModelFilter(show);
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
  const groupingChoice = createChoice<Grouping>('List', (chosen) => {
    grouping = chosen;
    show();
  });
  groupingChoice.show(GROUPINGS, grouping);
  const listBox = createElement(
    'section',
    { className: 'usage-box' },
    createElement('h3', { textContent: 'Where the tokens went' }),
    groupingChoice.element,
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
  const empty = createElement('p', { className: 'usage-box quiet usage-empty' });
  const copyResult = createElement('p', { className: 'usage-copied', role: 'status' });
  const copyButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy summary',
  });
  copyButton.addEventListener('click', async () => {
    copyResult.textContent = await copyText(writeUsageAsText(readChoice(new Date())));
  });
  const timeChoice = createChoice('Time', choosePeriod);
  timeChoice.show(PERIODS, period);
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
      createElement(
        'div',
        { className: 'usage-choices' },
        timeChoice.element,
        modelFilter.element,
      ),
      numbers,
      empty,
    ),
  );
  return {
    showWorkOf(goals, modelNames) {
      allRecords = listTokenRecords(goals);
      names = modelNames;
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

  function readChoice(today: Date): UsageChoice {
    return {
      ...modelFilter.chooseModels(allRecords, names),
      modelLabels: names.modelLabels,
      span: opened?.span ?? findPeriodSpan(period, allRecords, today),
    };
  }

  function choosePeriod(chosen: Period): void {
    period = chosen;
    opened = null;
    openedButton.hidden = true;
    timeChoice.show(PERIODS, chosen);
    show();
  }

  function openBar(bar: UsageBar): void {
    if (isSameDay(bar.firstDay, new Date())) return choosePeriod(TODAY);
    opened = { name: bar.name, span: findBarSpan(bar) };
    openedButton.textContent = `${bar.name} ×`;
    openedButton.title = `Back to ${period.label}`;
    openedButton.hidden = false;
    timeChoice.show(PERIODS, null);
    show();
  }

  function show(): void {
    const today = new Date();
    const choice = readChoice(today);
    const { records, modelLabels, modelsName, span } = choice;
    const key = JSON.stringify([choice, grouping.label]);
    if (key === shownKey) return;
    shownKey = key;
    copyResult.textContent = '';
    const chosenRecords = chooseRecords(records, span);
    empty.hidden = chosenRecords.length > 0;
    empty.textContent =
      modelsName === null
        ? 'No model used tokens in this time.'
        : `Mica used no tokens with ${modelsName} in this time.`;
    numbers.hidden = chosenRecords.length === 0;
    copyButton.disabled = chosenRecords.length === 0;
    if (chosenRecords.length === 0) return;

    const count = addUpTokens(chosenRecords);
    const allTokens = countAllTokens(count);
    const sentences = summarizeUsage(choice);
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
    showGroups(groupRecords(chosenRecords, grouping, modelLabels));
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
