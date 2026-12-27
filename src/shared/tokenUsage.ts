import type { AgentId } from './agents.ts';
import type { Usage } from './events.ts';
import { findWorkSection, type GoalView, type WorkSection } from './goalView.ts';

export type TokenCount = Usage & { answerCount: number; uncountedCount: number; costUsd: number };

export type TokenEntry = TokenCount & {
  day: string;
  hour: number | null;
  modelId: string;
  agentId: AgentId;
};

export type SavedTokenEntry = Omit<TokenEntry, 'hour'> & { hour?: number | null };

export type TokenRecord = TokenEntry & {
  goalId: string;
  goalTitle: string;
  project: string;
  section: WorkSection;
  isDeleted: boolean;
};

const NO_TOKENS: TokenCount = {
  inputTokens: 0,
  cachedInputTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
  answerCount: 0,
  uncountedCount: 0,
  costUsd: 0,
};

const tokenFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function countAnswer(usage: Usage | null, costUsd: number): TokenCount {
  return usage
    ? { ...NO_TOKENS, ...usage, answerCount: 1, costUsd }
    : { ...NO_TOKENS, uncountedCount: 1, costUsd };
}

export function addTokenEntry(entries: TokenEntry[], added: TokenEntry): TokenEntry[] {
  const isSameKind = ({ day, hour, modelId, agentId }: TokenEntry) =>
    day === added.day &&
    hour === added.hour &&
    modelId === added.modelId &&
    agentId === added.agentId;
  return entries.some(isSameKind)
    ? entries.map((entry) => (isSameKind(entry) ? { ...entry, ...addUpTokens([entry, added]) } : entry))
    : [...entries, added];
}

export function listTokenRecords(goals: GoalView[]): TokenRecord[] {
  return goals.flatMap((goal) =>
    goal.tokenEntries.map((entry) => ({
      ...entry,
      goalId: goal.id,
      goalTitle: goal.title,
      project: goal.project,
      section: findWorkSection(goal),
      isDeleted: goal.isDeleted,
    })),
  );
}

export function addUpTokens(counts: TokenCount[]): TokenCount {
  return counts.reduce(
    (total, count) => ({
      inputTokens: total.inputTokens + count.inputTokens,
      cachedInputTokens: total.cachedInputTokens + count.cachedInputTokens,
      cacheWriteTokens: total.cacheWriteTokens + count.cacheWriteTokens,
      outputTokens: total.outputTokens + count.outputTokens,
      answerCount: total.answerCount + count.answerCount,
      uncountedCount: total.uncountedCount + count.uncountedCount,
      costUsd: total.costUsd + count.costUsd,
    }),
    NO_TOKENS,
  );
}

export function countAllTokens(usage: Usage): number {
  return (
    usage.inputTokens + usage.cachedInputTokens + usage.cacheWriteTokens + usage.outputTokens
  );
}

export function formatTokens(tokenCount: number): string {
  return tokenFormat.format(tokenCount);
}

export function formatShare(share: number): string {
  if (share > 0 && share < 0.01) return 'less than 1%';
  if (share > 0.99 && share < 1) return 'more than 99%';
  return `${Math.round(share * 100)}%`;
}
