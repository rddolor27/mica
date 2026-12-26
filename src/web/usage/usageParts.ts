import { nameAgent } from '../../shared/agents.ts';
import type { Usage } from '../../shared/events.ts';
import type { WorkSection } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  type TokenCount,
  type TokenRecord,
} from '../../shared/tokenUsage.ts';

const MS_PER_DAY = 86_400_000;
const FEWEST_BARS = 7;
const MOST_BARS = 30;

export type ModelLabels = Record<string, string>;

export type Period = { label: string; dayCount: number | null };

export const LAST_7_DAYS: Period = { label: '7 days', dayCount: 7 };

export const PERIODS: Period[] = [
  { label: 'Today', dayCount: 1 },
  LAST_7_DAYS,
  { label: '30 days', dayCount: 30 },
  { label: 'All', dayCount: null },
];

export type Grouping = {
  label: string;
  findId(record: TokenRecord): string;
  findName(record: TokenRecord, modelLabels: ModelLabels): string;
  findProject?(record: TokenRecord): string | null;
};

export const BY_MODEL: Grouping = {
  label: 'By model',
  findId: ({ modelId }) => modelId,
  findName: ({ modelId }, modelLabels) => modelLabels[modelId] ?? modelId,
};

const SOLO_NAMES: Record<Exclude<WorkSection, 'team'>, string> = {
  chat: 'Your chats, without an agent',
  session: 'Your sessions, with one agent',
};

export const BY_AGENT: Grouping = {
  label: 'By agent',
  findId: ({ agentId, section }) => (section === 'team' ? agentId : section),
  findName: ({ agentId, section }) =>
    section === 'team' ? nameAgent(agentId) : SOLO_NAMES[section],
};

export const BY_IDEA: Grouping = {
  label: 'By idea, session or chat',
  findId: ({ goalId, isDeleted }) => (isDeleted ? 'deleted' : goalId),
  findName: ({ goalTitle, isDeleted }) => (isDeleted ? 'Your deleted chats' : goalTitle),
  findProject: ({ project, isDeleted }) => (isDeleted ? null : project),
};

export const GROUPINGS = [BY_MODEL, BY_AGENT, BY_IDEA];

export type UsageGroup = {
  id: string;
  name: string;
  project: string | null;
  tokenCount: number;
  share: number;
  costUsd: number;
};

export type UsageDay = { date: Date; count: TokenCount };

type TokenKind = { id: string; label: string; countTokens(usage: Usage): number };

export const TOKEN_KINDS: TokenKind[] = [
  { id: 'written', label: 'Written', countTokens: ({ outputTokens }) => outputTokens },
  {
    id: 'read',
    label: 'Read',
    countTokens: ({ inputTokens, cacheWriteTokens }) => inputTokens + cacheWriteTokens,
  },
  {
    id: 'cached',
    label: 'Read from cache',
    countTokens: ({ cachedInputTokens }) => cachedInputTokens,
  },
];

const exactFormat = new Intl.NumberFormat('en-US');

export function formatExactly(count: number): string {
  return exactFormat.format(count);
}

export function chooseRecords(
  records: TokenRecord[],
  { dayCount }: Period,
  today: Date,
): TokenRecord[] {
  return dayCount === null ? records : keepDays(records, today, 0, dayCount);
}

export function chooseEarlierRecords(
  records: TokenRecord[],
  { dayCount }: Period,
  today: Date,
): TokenRecord[] {
  return dayCount === null ? [] : keepDays(records, today, dayCount, dayCount);
}

export function findFirstDay(records: TokenRecord[], { dayCount }: Period, today: Date): Date {
  return dayCount === null
    ? new Date(Math.min(...records.map(({ day }) => Date.parse(day))))
    : findDayBefore(today, dayCount - 1);
}

export function groupRecords(
  records: TokenRecord[],
  { findId, findName, findProject }: Grouping,
  modelLabels: ModelLabels,
): UsageGroup[] {
  const allTokens = countAllTokens(addUpTokens(records));
  return [...Map.groupBy(records, findId)]
    .flatMap(([id, grouped]) => {
      const [first] = grouped;
      if (!first) return [];
      const total = addUpTokens(grouped);
      const tokenCount = countAllTokens(total);
      return {
        id,
        name: findName(first, modelLabels),
        project: findProject?.(first) ?? null,
        tokenCount,
        share: tokenCount / Math.max(allTokens, 1),
        costUsd: total.costUsd,
      };
    })
    .filter(({ tokenCount }) => tokenCount > 0)
    .toSorted((a, b) => b.tokenCount - a.tokenCount || a.name.localeCompare(b.name));
}

export function listDays(records: TokenRecord[], period: Period, today: Date): UsageDay[] {
  const firstDay = findFirstDay(records, period, today);
  const ageInDays = Math.round((findDayBefore(today, 0).getTime() - firstDay.getTime()) / MS_PER_DAY);
  const barCount = period.dayCount ?? Math.min(Math.max(ageInDays + 1, FEWEST_BARS), MOST_BARS);
  const recordsByDay = Map.groupBy(records, ({ day }) => day);
  return Array.from({ length: barCount }, (_, index) => {
    const date = findDayBefore(today, barCount - 1 - index);
    return { date, count: addUpTokens(recordsByDay.get(date.toDateString()) ?? []) };
  });
}

function keepDays(
  records: TokenRecord[],
  today: Date,
  skippedDays: number,
  dayCount: number,
): TokenRecord[] {
  const days = new Set(
    Array.from({ length: dayCount }, (_, index) =>
      findDayBefore(today, skippedDays + index).toDateString(),
    ),
  );
  return records.filter(({ day }) => days.has(day));
}

function findDayBefore(today: Date, dayCount: number): Date {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() - dayCount);
}
