import { findLocalDay } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  type TokenCount,
  type TokenRecord,
} from '../../shared/tokenUsage.ts';

const MS_PER_DAY = 86_400_000;
const HOURS_PER_DAY = 24;
const HOURS_PER_LABEL = 4;
const MOST_DAY_BARS = 92;
const MOST_LABELS = 7;

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const dayOfOtherYearFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const weekdayLabelFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' });
const dayLabelFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const monthLabelFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });

export type Period = { label: string; dayCount: number | null };

export const TODAY: Period = { label: 'Today', dayCount: 1 };

export const LAST_7_DAYS: Period = { label: '7 days', dayCount: 7 };

export const PERIODS: Period[] = [
  TODAY,
  LAST_7_DAYS,
  { label: '30 days', dayCount: 30 },
  { label: 'All', dayCount: null },
];

type DayRange = { firstDay: Date; lastDay: Date };

export type TimeSpan = DayRange & {
  opening: string;
  comparison: { start: string; earlier: string } | null;
};

export type BarUnit = 'hour' | 'day' | 'month';

export type UsageBar = DayRange & { name: string; when: string; label: string; count: TokenCount };

export type BarSet = { unit: BarUnit; bars: UsageBar[]; tokensWithoutHour: number };

export function findPeriodSpan(
  { dayCount }: Period,
  records: TokenRecord[],
  today: Date,
): TimeSpan {
  const lastDay = findDayBefore(today, 0);
  if (dayCount === null) {
    const firstTime = Math.min(lastDay.getTime(), ...records.map(({ day }) => Date.parse(day)));
    return { firstDay: new Date(firstTime), lastDay, opening: 'In all,', comparison: null };
  }
  const range = { firstDay: findDayBefore(today, dayCount - 1), lastDay };
  return dayCount === 1
    ? {
        ...range,
        opening: 'Today',
        comparison: { start: 'So far that is', earlier: 'all of yesterday' },
      }
    : {
        ...range,
        opening: `In the last ${dayCount} days`,
        comparison: { start: 'That is', earlier: `in the ${dayCount} days before` },
      };
}

export function findBarSpan({ firstDay, lastDay, when }: UsageBar): TimeSpan {
  const dayCount = countDays({ firstDay, lastDay });
  return {
    firstDay,
    lastDay,
    opening: when.charAt(0).toUpperCase() + when.slice(1),
    comparison: {
      start: 'That is',
      earlier: dayCount === 1 ? 'the day before' : `in the ${dayCount} days before`,
    },
  };
}

export function chooseRecords(
  records: TokenRecord[],
  { firstDay, lastDay }: DayRange,
): TokenRecord[] {
  return records.filter(({ day }) => {
    const time = Date.parse(day);
    return time >= firstDay.getTime() && time <= lastDay.getTime();
  });
}

export function chooseEarlierRecords(records: TokenRecord[], span: TimeSpan): TokenRecord[] {
  if (span.comparison === null) return [];
  return chooseRecords(records, {
    firstDay: findDayBefore(span.firstDay, countDays(span)),
    lastDay: findDayBefore(span.firstDay, 1),
  });
}

export function listBars(records: TokenRecord[], span: TimeSpan, today: Date): BarSet {
  const dayCount = countDays(span);
  if (dayCount === 1) return listHours(records, span);
  return dayCount <= MOST_DAY_BARS
    ? { unit: 'day', bars: listDays(records, span, today), tokensWithoutHour: 0 }
    : { unit: 'month', bars: listMonths(records, span), tokensWithoutHour: 0 };
}

export function isSameDay(day: Date, otherDay: Date): boolean {
  return findLocalDay(day) === findLocalDay(otherDay);
}

function listHours(records: TokenRecord[], { firstDay, lastDay }: DayRange): BarSet {
  const recordsByHour = Map.groupBy(records, ({ hour }) => hour);
  const bars = Array.from({ length: HOURS_PER_DAY }, (_, hour) => {
    const name = `${formatHour(hour)} to ${formatHour(hour + 1)}`;
    return {
      firstDay,
      lastDay,
      name,
      when: `from ${name}`,
      label: hour % HOURS_PER_LABEL === 0 ? formatHour(hour) : '',
      count: addUpTokens(recordsByHour.get(hour) ?? []),
    };
  });
  const tokensWithoutHour = countAllTokens(addUpTokens(recordsByHour.get(null) ?? []));
  return { unit: 'hour', bars, tokensWithoutHour };
}

function listDays(records: TokenRecord[], span: DayRange, today: Date): UsageBar[] {
  const barCount = countDays(span);
  const labelFormat = barCount <= MOST_LABELS ? weekdayLabelFormat : dayLabelFormat;
  const recordsByDay = Map.groupBy(records, ({ day }) => day);
  return Array.from({ length: barCount }, (_, index) => {
    const day = findDayBefore(span.lastDay, barCount - 1 - index);
    const label = isSameDay(day, today) ? 'Today' : labelFormat.format(day);
    const name = nameDay(day, today);
    return {
      firstDay: day,
      lastDay: day,
      name,
      when: `on ${name}`,
      label: hasLabel(index, barCount) ? label : '',
      count: addUpTokens(recordsByDay.get(findLocalDay(day)) ?? []),
    };
  });
}

function listMonths(records: TokenRecord[], { firstDay, lastDay }: DayRange): UsageBar[] {
  const firstMonth = countMonths(firstDay);
  const barCount = countMonths(lastDay) - firstMonth + 1;
  const recordsByMonth = Map.groupBy(records, ({ day }) => countMonths(new Date(day)));
  return Array.from({ length: barCount }, (_, index) => {
    const start = new Date(firstDay.getFullYear(), firstDay.getMonth() + index, 1);
    const end = new Date(firstDay.getFullYear(), firstDay.getMonth() + index + 1, 0);
    const name = monthFormat.format(start);
    return {
      firstDay: start < firstDay ? firstDay : start,
      lastDay: end > lastDay ? lastDay : end,
      name,
      when: `in ${name}`,
      label: hasLabel(index, barCount) ? monthLabelFormat.format(start) : '',
      count: addUpTokens(recordsByMonth.get(firstMonth + index) ?? []),
    };
  });
}

function hasLabel(index: number, barCount: number): boolean {
  return (barCount - 1 - index) % Math.ceil(barCount / MOST_LABELS) === 0;
}

function nameDay(day: Date, today: Date): string {
  const format = day.getFullYear() === today.getFullYear() ? dayFormat : dayOfOtherYearFormat;
  return format.format(day);
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function countDays({ firstDay, lastDay }: DayRange): number {
  return Math.round((lastDay.getTime() - firstDay.getTime()) / MS_PER_DAY) + 1;
}

function countMonths(day: Date): number {
  return day.getFullYear() * 12 + day.getMonth();
}

function findDayBefore(day: Date, dayCount: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - dayCount);
}
