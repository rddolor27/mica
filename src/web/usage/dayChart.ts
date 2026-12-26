import { countAllTokens, formatTokens } from '../../shared/tokenUsage.ts';
import { countOf, createElement } from '../dom.ts';
import { formatExactly, TOKEN_KINDS, type UsageDay } from './usageParts.ts';

const MOST_DAY_LABELS = 7;
const SMALLEST_SCALE = 10;

const longDayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export function createDayChart() {
  let days: UsageDay[] = [];
  let pointedIndex: number | null = null;
  const title = createElement('h3', {});
  const amount = createElement('strong', {});
  const dayText = createElement('span', { className: 'quiet' });
  const scale = createElement('div', { className: 'usage-scale' });
  const bars = createElement('div', { className: 'usage-bars' });
  const plot = createElement(
    'div',
    { className: 'usage-plot', role: 'slider', tabIndex: 0, ariaLabel: 'Day', ariaValueMin: '1' },
    scale,
    bars,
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
  plot.addEventListener('keydown', (event) => {
    const newIndex = findNextIndex(event.key, pointedIndex ?? days.length - 1, days.length - 1);
    if (newIndex === null) return;
    event.preventDefault();
    pointAt(newIndex);
  });
  plot.addEventListener('focus', () => pointAt(pointedIndex ?? days.length - 1));
  plot.addEventListener('blur', () => pointAt(null));
  plot.addEventListener('pointerleave', () => pointAt(null));
  const element = createElement(
    'section',
    { className: 'usage-box usage-chart' },
    createElement(
      'div',
      { className: 'usage-chart-head' },
      title,
      createElement('p', { className: 'usage-readout' }, amount, ' ', dayText),
    ),
    plot,
    createElement('ul', { className: 'usage-legend' }, ...legend.map(({ element }) => element)),
    createElement('div', { className: 'usage-table' }, table),
  );
  return { element, show };

  function show(newDays: UsageDay[]): void {
    days = newDays;
    const scaleTop = findScaleTop(Math.max(...days.map(({ count }) => countAllTokens(count))));
    title.textContent = `Tokens for each day, last ${countOf(days.length, 'day')}`;
    scale.replaceChildren(
      ...[scaleTop, scaleTop / 2, 0].map((mark) =>
        createElement('span', { textContent: formatTokens(mark) }),
      ),
    );
    bars.replaceChildren(
      ...days.map((day, index) => {
        const column = createDayColumn(day, scaleTop, findDayLabel(days, index));
        column.addEventListener('pointerenter', () => pointAt(index));
        return column;
      }),
    );
    table.replaceChildren(
      createElement('caption', { textContent: 'Tokens for each day' }),
      ...days.map(createDayRow),
    );
    pointAt(pointedIndex !== null && pointedIndex < days.length ? pointedIndex : null);
  }

  function pointAt(index: number | null): void {
    pointedIndex = index;
    const shownIndex = index ?? findBusiestIndex(days);
    const day = days[shownIndex];
    if (!day) return;
    const date = longDayFormat.format(day.date);
    const tokenCount = countAllTokens(day.count);
    amount.textContent = formatTokens(tokenCount);
    amount.title = formatExactly(tokenCount);
    for (const { kind, value } of legend) {
      value.textContent = formatTokens(kind.countTokens(day.count));
      value.title = formatExactly(kind.countTokens(day.count));
    }
    dayText.textContent =
      index === null ? `on the busiest day, ${date}` : `on ${date}, ${describeAnswers(day)}`;
    [...bars.children].forEach((column, position) =>
      column.toggleAttribute('data-pointed', position === index),
    );
    plot.ariaValueMax = String(days.length);
    plot.ariaValueNow = String(shownIndex + 1);
    plot.ariaValueText = `${date}: ${formatExactly(tokenCount)} tokens in ${describeAnswers(day)}. ${describeKinds(day).join(', ')}`;
  }
}

function createDayColumn({ count }: UsageDay, scaleTop: number, label: string): HTMLElement {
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
    { className: 'usage-day', data: { isEmpty: String(tokenCount === 0) } },
    createElement('div', { className: 'usage-bar-space' }, bar),
    createElement('span', { className: 'usage-day-label', textContent: label }),
  );
}

function createDayRow(day: UsageDay): HTMLElement {
  return createElement(
    'tr',
    {},
    createElement('th', { scope: 'row', textContent: longDayFormat.format(day.date) }),
    createElement('td', { textContent: `${formatExactly(countAllTokens(day.count))} tokens` }),
    ...describeKinds(day).map((textContent) => createElement('td', { textContent })),
    createElement('td', { textContent: describeAnswers(day) }),
  );
}

function describeAnswers({ count }: UsageDay): string {
  return countOf(count.answerCount, 'answer');
}

function describeKinds({ count }: UsageDay): string[] {
  return TOKEN_KINDS.map(
    ({ label, countTokens }) => `${label}: ${formatExactly(countTokens(count))}`,
  );
}

function findDayLabel(days: UsageDay[], index: number): string {
  const daysAgo = days.length - 1 - index;
  const day = days[index];
  if (!day || daysAgo % Math.ceil(days.length / MOST_DAY_LABELS) !== 0) return '';
  if (daysAgo === 0) return 'Today';
  return (days.length <= MOST_DAY_LABELS ? weekdayFormat : dateFormat).format(day.date);
}

function findBusiestIndex(days: UsageDay[]): number {
  const highest = Math.max(...days.map(({ count }) => countAllTokens(count)));
  return days.findLastIndex(({ count }) => countAllTokens(count) === highest);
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
