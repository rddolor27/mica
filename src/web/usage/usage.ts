import { formatUsd } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  formatShare,
  formatTokens,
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

let newestRecords: TokenRecord[] = [];
let newestLabels: ModelLabels = {};
let showNewest = (): void => {};

export function showUsage(records: TokenRecord[], modelLabels: Record<string, string>): void {
  newestRecords = records;
  newestLabels = modelLabels;
  if (findElement<HTMLDialogElement>('usage').open) showNewest();
}

export function prepareUsage(openGoal: (goalId: string) => void): void {
  const dialog = findElement<HTMLDialogElement>('usage');
  const workspace = findElement('workspace');
  const page = createUsagePage(closeUsage, (goalId) => {
    closeUsage();
    openGoal(goalId);
  });
  showNewest = page.show;
  dialog.append(page.element);
  findElement('open-usage').addEventListener('click', openUsage);
  findElement('today-tokens').addEventListener('click', () => {
    if (dialog.open) closeUsage();
    else openUsage();
  });
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && dialog.open) closeUsage();
  });

  function openUsage(): void {
    if (workspace.inert) return;
    page.show();
    page.loadPlanLimits();
    dialog.show();
    workspace.inert = true;
    dialog.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  function closeUsage(): void {
    workspace.inert = false;
    dialog.close();
  }
}

function createUsagePage(closeUsage: () => void, openIdea: (goalId: string) => void) {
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
    textContent: 'No agent used tokens in this time.',
  });
  const copyResult = createElement('p', { className: 'usage-copied', role: 'status' });
  const copyButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy summary',
  });
  const closeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Close',
  });
  copyButton.addEventListener('click', async () => {
    const text = writeUsageAsText(newestRecords, newestLabels, period, new Date());
    copyResult.textContent = await copyText(text);
  });
  closeButton.addEventListener('click', closeUsage);
  const element = createElement(
    'div',
    { className: 'usage-page' },
    createElement(
      'div',
      { className: 'usage-content' },
      createElement('h2', { textContent: 'Token usage' }),
      createElement('p', { className: 'quiet', textContent: INTRODUCTION }),
      planLimits.element,
      createChoice('Time', PERIODS, period, (chosen) => {
        period = chosen;
        show();
      }),
      numbers,
      empty,
    ),
    createElement('div', { className: 'usage-actions' }, copyResult, copyButton, closeButton),
  );
  return { element, show, loadPlanLimits: planLimits.load };

  function show(): void {
    const today = new Date();
    const key = JSON.stringify([
      newestRecords,
      newestLabels,
      period.label,
      grouping.label,
      today.toDateString(),
    ]);
    if (key === shownKey) return;
    shownKey = key;
    copyResult.textContent = '';
    const records = chooseRecords(newestRecords, period, today);
    empty.hidden = records.length > 0;
    numbers.hidden = records.length === 0;
    copyButton.disabled = records.length === 0;
    if (records.length === 0) return;

    const count = addUpTokens(records);
    const allTokens = countAllTokens(count);
    const sentences = summarizeUsage(newestRecords, newestLabels, period, today);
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
    if (period.dayCount !== 1) chart.show(listDays(records, period, today));
    showGroups(groupRecords(records, grouping, newestLabels));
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
    title: 'Open this idea',
    textContent: title,
  });
  button.addEventListener('click', () => openIdea(goalId));
  return button;
}
