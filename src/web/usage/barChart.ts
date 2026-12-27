import { countAllTokens, formatTokens } from '../../shared/tokenUsage.ts';
import { countOf, createElement } from '../dom.ts';
import { formatExactly, TOKEN_KINDS } from './usageParts.ts';
import type { BarSet, BarUnit, UsageBar } from './usageTime.ts';

const SMALLEST_SCALE = 10;

const UNIT_TEXTS: Record<BarUnit, { busiest: string; hint: string | null }> = {
  hour: { busiest: 'in the busiest hour', hint: null },
  day: { busiest: 'on the busiest day', hint: 'Click a day to see its hours.' },
  month: { busiest: 'in the busiest month', hint: 'Click a month to see its days.' },
};

export function createBarChart(openBar: (bar: UsageBar) => void) {
  let unit: BarUnit = 'day';
  let bars: UsageBar[] = [];
  let pointedIndex: number | null = null;
  const title = createElement('h3', {});
  const amount = createElement('strong', {});
  const timeText = createElement('span', { className: 'quiet' });
  const scale = createElement('div', { className: 'usage-scale' });
  const columns = createElement('div', { className: 'usage-columns' });
  const plot = createElement(
    'div',
    { className: 'usage-plot', role: 'slider', tabIndex: 0, ariaValueMin: '1' },
    scale,
    columns,
  );
  const table = createElement('table', {});
  const legend = TOKEN_KINDS.map((kind) => {
    const value = createElement('strong', {});
    const element = createElement(
      'li',
      {},
      createElement('span', { className: 'usage-swatch', data: { kind: kind.id } }),
      kind.label,
      ' ',
      value,
    );
    return { kind, value, element };
  });
  const hint = createElement('p', { className: 'usage-hint' });
  const missingHours = createElement('p', { className: 'quiet' });
  plot.addEventListener('keydown', (event) => {
    const index = pointedIndex ?? bars.length - 1;
    if (event.key === 'Enter') return openAt(index);
    const newIndex = findNextIndex(event.key, index, bars.length - 1);
    if (newIndex === null) return;
    event.preventDefault();
    pointAt(newIndex);
  });
  plot.addEventListener('focus', () => pointAt(pointedIndex ?? bars.length - 1));
  plot.addEventListener('blur', () => pointAt(null));
  plot.addEventListener('pointerleave', () => pointAt(null));
  const element = createElement(
    'section',
    { className: 'usage-box usage-chart' },
    createElement(
      'div',
      { className: 'usage-chart-head' },
      title,
      createElement('p', { className: 'usage-readout' }, amount, ' ', timeText),
    ),
    plot,
    createElement(
      'div',
      { className: 'usage-chart-foot' },
      createElement('ul', { className: 'usage-legend' }, ...legend.map((entry) => entry.element)),
      hint,
    ),
    missingHours,
    createElement('div', { className: 'usage-table' }, table),
  );
  return { element, show };

  function show(set: BarSet, openedName: string | null): void {
    ({ unit, bars } = set);
    const scaleTop = findScaleTop(Math.max(...bars.map(({ count }) => countAllTokens(count))));
    title.textContent = `Tokens for each ${unit}${openedName === null ? '' : `, ${openedName}`}`;
    plot.ariaLabel = title.textContent;
    plot.toggleAttribute('data-can-open', UNIT_TEXTS[unit].hint !== null);
    hint.textContent = UNIT_TEXTS[unit].hint;
    missingHours.hidden = set.tokensWithoutHour === 0;
    missingHours.textContent = `${formatTokens(set.tokensWithoutHour)} tokens are not in the graph. They belong to chats that were deleted before Mica saved the hour.`;
    scale.replaceChildren(
      ...[scaleTop, scaleTop / 2, 0].map((mark) =>
        createElement('span', { textContent: formatTokens(mark) }),
      ),
    );
    columns.replaceChildren(
      ...bars.map((bar, index) => {
        const column = createColumn(bar, scaleTop);
        column.addEventListener('pointerenter', () => pointAt(index));
        column.addEventListener('click', () => openAt(index));
        return column;
      }),
    );
    table.replaceChildren(
      createElement('caption', { textContent: title.textContent }),
      ...bars.map(createTableRow),
    );
    pointAt(pointedIndex !== null && pointedIndex < bars.length ? pointedIndex : null);
  }

  function openAt(index: number): void {
    const bar = bars[index];
    if (!bar || UNIT_TEXTS[unit].hint === null || countAllTokens(bar.count) === 0) return;
    pointedIndex = null;
    openBar(bar);
  }

  function pointAt(index: number | null): void {
    pointedIndex = index;
    const shownIndex = index ?? findBusiestIndex(bars);
    const bar = bars[shownIndex];
    if (!bar) return;
    const tokenCount = countAllTokens(bar.count);
    amount.textContent = formatTokens(tokenCount);
    amount.title = formatExactly(tokenCount);
    for (const { kind, value } of legend) {
      value.textContent = formatTokens(kind.countTokens(bar.count));
      value.title = formatExactly(kind.countTokens(bar.count));
    }
    timeText.textContent =
      index === null
        ? `${UNIT_TEXTS[unit].busiest}, ${bar.name}`
        : `${bar.when}, ${describeAnswers(bar)}`;
    [...columns.children].forEach((column, position) =>
      column.toggleAttribute('data-pointed', position === index),
    );
    plot.ariaValueMax = String(bars.length);
    plot.ariaValueNow = String(shownIndex + 1);
    plot.ariaValueText = `${bar.name}: ${formatExactly(tokenCount)} tokens in ${describeAnswers(bar)}. ${describeKinds(bar).join(', ')}`;
  }
}

function createColumn({ count, label }: UsageBar, scaleTop: number): HTMLElement {
  const tokenCount = countAllTokens(count);
  const bar = createElement(
    'span',
    { className: 'usage-bar' },
    ...TOKEN_KINDS.filter((kind) => kind.countTokens(count) > 0).map((kind) => {
      const part = createElement('span', { data: { kind: kind.id } });
      part.style.flexGrow = String(kind.countTokens(count));
      return part;
    }),
  );
  bar.style.setProperty('--height', `${(tokenCount / scaleTop) * 100}%`);
  return createElement(
    'div',
    { className: 'usage-column', data: { isEmpty: String(tokenCount === 0) } },
    createElement('div', { className: 'usage-bar-space' }, bar),
    createElement('span', { className: 'usage-column-label', textContent: label }),
  );
}

function createTableRow(bar: UsageBar): HTMLElement {
  return createElement(
    'tr',
    {},
    createElement('th', { scope: 'row', textContent: bar.name }),
    createElement('td', { textContent: `${formatExactly(countAllTokens(bar.count))} tokens` }),
    ...describeKinds(bar).map((textContent) => createElement('td', { textContent })),
    createElement('td', { textContent: describeAnswers(bar) }),
  );
}

function describeAnswers({ count }: UsageBar): string {
  return countOf(count.answerCount, 'answer');
}

function describeKinds({ count }: UsageBar): string[] {
  return TOKEN_KINDS.map(
    ({ label, countTokens }) => `${label}: ${formatExactly(countTokens(count))}`,
  );
}

function findBusiestIndex(bars: UsageBar[]): number {
  const highest = Math.max(...bars.map(({ count }) => countAllTokens(count)));
  return bars.findLastIndex(({ count }) => countAllTokens(count) === highest);
}

function findScaleTop(highestCount: number): number {
  const highest = Math.max(highestCount, SMALLEST_SCALE);
  const unit = 10 ** Math.floor(Math.log10(highest));
  return ([1, 2, 5].find((step) => step * unit >= highest) ?? 10) * unit;
}

function findNextIndex(key: string, index: number, lastIndex: number): number | null {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(index - 1, 0);
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(index + 1, lastIndex);
    case 'Home':
      return 0;
    case 'End':
      return lastIndex;
    default:
      return null;
  }
}
