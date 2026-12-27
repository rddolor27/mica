import { nameAgent } from '../../shared/agents.ts';
import type { Usage } from '../../shared/events.ts';
import type { WorkSection } from '../../shared/goalView.ts';
import { addUpTokens, countAllTokens, type TokenRecord } from '../../shared/tokenUsage.ts';

export type ModelLabels = Record<string, string>;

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
