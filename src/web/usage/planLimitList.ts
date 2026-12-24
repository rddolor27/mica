import type { PlanLimits, PlanWindow } from '../../shared/planLimits.ts';
import { countOf, createElement } from '../dom.ts';
import { request } from '../requests.ts';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 10_080;

const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });

export function createPlanLimitList() {
  const list = createElement('ul', { className: 'usage-list' });
  const note = createElement('p', { className: 'quiet' });
  const element = createElement(
    'section',
    { className: 'usage-plans', hidden: true },
    createElement('h3', { textContent: 'Your plans' }),
    note,
    list,
  );
  return { element, load };

  async function load(): Promise<void> {
    if (!list.hasChildNodes()) showNote('Asking how much of your plan is used…');
    const reply = await request<PlanLimits[]>('/api/plan-limits');
    if (!reply.ok) return showNote(reply.message);
    const now = new Date();
    const rows = reply.value.flatMap((limits) => createRows(limits, now));
    list.replaceChildren(...rows);
    note.hidden = true;
    element.hidden = rows.length === 0;
  }

  function showNote(text: string): void {
    note.textContent = text;
    note.hidden = false;
    element.hidden = false;
  }
}

function createRows({ label, windows, comesWithAnswers }: PlanLimits, now: Date): HTMLElement[] {
  if (windows.length > 0) return windows.map((window) => createWindowRow(label, window, now));
  const reason = comesWithAnswers
    ? 'It says this only together with an answer. There was none since Mica started.'
    : 'It did not say this time. Open this page again in a minute.';
  return [createRow({ label, details: reason, amount: 'Not known', readAt: null, percent: null })];
}

function createWindowRow(label: string, window: PlanWindow, now: Date): HTMLElement {
  const { usedPercent, isUsedUp, startsAgainAt, readAt } = window;
  const length = describeLength(window.lengthMinutes);
  const readTime = describeMoment(new Date(readAt), now);
  if (startsAgainAt !== null && new Date(startsAgainAt) <= now) {
    const start = describeMoment(new Date(startsAgainAt), now);
    return createRow({
      label,
      details: `${length} It started again ${start}, and there is no new number since then.`,
      amount: 'Not known',
      readAt: readTime,
      percent: null,
    });
  }
  const nextStart =
    startsAgainAt === null
      ? 'It did not say when it starts again.'
      : `Starts again ${describeMoment(new Date(startsAgainAt), now)}.`;
  const missingPercent = usedPercent === null ? ' It did not say the percent.' : '';
  return createRow({
    label,
    details: `${length} ${nextStart}${missingPercent}`,
    amount: describeAmount(usedPercent, isUsedUp),
    readAt: readTime,
    percent: usedPercent,
  });
}

function describeAmount(usedPercent: number | null, isUsedUp: boolean | null): string {
  if (isUsedUp) return 'Used up';
  if (usedPercent !== null) return `${usedPercent}% used`;
  return isUsedUp === null ? 'Not known' : 'Not used up';
}

function describeLength(lengthMinutes: number | null): string {
  if (lengthMinutes === null) return 'Limit of the plan.';
  if (lengthMinutes === MINUTES_PER_WEEK) return 'Limit for 1 week.';
  if (lengthMinutes % MINUTES_PER_DAY === 0) {
    return `Limit for ${countOf(lengthMinutes / MINUTES_PER_DAY, 'day')}.`;
  }
  return lengthMinutes % MINUTES_PER_HOUR === 0
    ? `Limit for ${countOf(lengthMinutes / MINUTES_PER_HOUR, 'hour')}.`
    : `Limit for ${countOf(lengthMinutes, 'minute')}.`;
}

function describeMoment(moment: Date, now: Date): string {
  const time = `at ${timeFormat.format(moment)}`;
  if (moment.toDateString() === now.toDateString()) return time;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (moment.toDateString() === tomorrow.toDateString()) return `tomorrow ${time}`;
  return `on ${dateFormat.format(moment)} ${time}`;
}

type PlanRow = {
  label: string;
  details: string;
  amount: string;
  readAt: string | null;
  percent: number | null;
};

function createRow({ label, details, amount, readAt, percent }: PlanRow): HTMLElement {
  return createElement(
    'li',
    {},
    createElement(
      'div',
      { className: 'usage-name' },
      label,
      createElement('span', { className: 'quiet', textContent: details }),
    ),
    createElement(
      'div',
      { className: 'usage-amount' },
      createElement('strong', { textContent: amount }),
      readAt !== null && createElement('span', { className: 'quiet', textContent: `read ${readAt}` }),
    ),
    percent !== null && createShareBar(percent),
  );
}

function createShareBar(percent: number): HTMLElement {
  const bar = createElement('span', { className: 'usage-share', ariaHidden: 'true' });
  bar.style.setProperty('--share', `${Math.min(percent, 100)}%`);
  return bar;
}
