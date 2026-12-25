import { nameAgentInSentence } from '../../shared/agents.ts';
import { formatUsd } from '../../shared/goalView.ts';
import {
  addUpTokens,
  countAllTokens,
  formatShare,
  formatTokens,
  type TokenRecord,
} from '../../shared/tokenUsage.ts';
import {
  BY_AGENT,
  BY_IDEA,
  BY_MODEL,
  chooseEarlierRecords,
  chooseRecords,
  findFirstDay,
  formatExactly,
  type Grouping,
  groupRecords,
  type ModelLabels,
  type Period,
  type UsageGroup,
} from './usageParts.ts';

const MOST_COPIED_ROWS = 5;
const SAME_WITHIN_SHARE = 0.1;

const BY_AGENT_IN_SENTENCE: Grouping = {
  ...BY_AGENT,
  findName: ({ agentId, section }) =>
    section === 'team' ? nameAgentInSentence(agentId) : `your ${section}s`,
};

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function summarizeUsage(
  records: TokenRecord[],
  modelLabels: ModelLabels,
  period: Period,
  today: Date,
): string[] {
  const chosen = chooseRecords(records, period, today);
  const total = addUpTokens(chosen);
  const tokenCount = countAllTokens(total);
  if (tokenCount === 0) return describeAnswersWithoutTokens(total.answerCount, period);
  const earlierTokenCount = countAllTokens(
    addUpTokens(chooseEarlierRecords(records, period, today)),
  );
  return [
    `${describePeriod(period)} Mica used ${formatTokens(tokenCount)} tokens in ${countAnswers(total.answerCount)}.`,
    describeChange(tokenCount, earlierTokenCount, period),
    describeBiggest(
      groupRecords(chosen, BY_AGENT_IN_SENTENCE, modelLabels),
      groupRecords(chosen, BY_MODEL, modelLabels),
    ),
    describeCache(total.cachedInputTokens / tokenCount),
  ].filter((sentence) => sentence !== null);
}

export function writeUsageAsText(
  records: TokenRecord[],
  modelLabels: ModelLabels,
  period: Period,
  today: Date,
): string {
  const chosen = chooseRecords(records, period, today);
  if (chosen.length === 0) return `Token usage in Mica, ${dateFormat.format(today)}\n\nNo answers.`;
  const total = addUpTokens(chosen);
  const dates = dateFormat.formatRange(findFirstDay(chosen, period, today), today);
  const totals = [
    `All tokens: ${formatExactly(countAllTokens(total))}`,
    `Read: ${formatExactly(total.inputTokens + total.cacheWriteTokens)}`,
    `Read again from cache: ${formatExactly(total.cachedInputTokens)}`,
    `Written: ${formatExactly(total.outputTokens)}`,
    `Answers: ${formatExactly(total.answerCount)}`,
    `Cost: ${formatUsd(total.costUsd)}`,
    ...(total.uncountedCount > 0 ? [describeUncounted(total.uncountedCount)] : []),
  ];
  return [
    `Token usage in Mica, ${dates}`,
    summarizeUsage(records, modelLabels, period, today).join(' '),
    totals.join('\n'),
    ...[BY_MODEL, BY_AGENT, BY_IDEA].map((grouping) =>
      writeList(grouping.label, groupRecords(chosen, grouping, modelLabels)),
    ),
  ]
    .filter((part) => part !== '')
    .join('\n\n');
}

export function describeUncounted(uncountedCount: number): string {
  return uncountedCount === 1
    ? '1 answer failed or was stopped. Its tokens are not known, so they are not counted here.'
    : `${countAnswers(uncountedCount)} failed or were stopped. Their tokens are not known, so they are not counted here.`;
}

function describeAnswersWithoutTokens(answerCount: number, period: Period): string[] {
  return answerCount === 0
    ? []
    : [
        `${describePeriod(period)} Mica got ${countAnswers(answerCount)}, but the model reported no tokens.`,
        'The fake model never uses any.',
      ];
}

function describePeriod({ dayCount }: Period): string {
  if (dayCount === null) return 'In all,';
  return dayCount === 1 ? 'Today' : `In the last ${dayCount} days`;
}

function describeBiggest(agents: UsageGroup[], models: UsageGroup[]): string | null {
  const agent = findBiggestOfMany(agents);
  const model = findBiggestOfMany(models);
  if (agent && model) {
    return `${startWithCapital(agent.name)} used the most (${formatShare(agent.share)}). Of the models, ${model.name} used the most (${formatShare(model.share)}).`;
  }
  if (agent) return `${startWithCapital(agent.name)} used the most (${formatShare(agent.share)}).`;
  return model ? `${model.name} used the most of all models (${formatShare(model.share)}).` : null;
}

function findBiggestOfMany(groups: UsageGroup[]): UsageGroup | null {
  const [biggest, second] = groups;
  return biggest && second ? biggest : null;
}

function describeCache(cachedShare: number): string | null {
  return cachedShare > 0.5
    ? `Most of the tokens (${formatShare(cachedShare)}) were read again from the cache, and those are cheap.`
    : null;
}

function describeChange(
  tokenCount: number,
  earlierTokenCount: number,
  { dayCount }: Period,
): string | null {
  if (earlierTokenCount === 0) return null;
  const start = dayCount === 1 ? 'So far that is' : 'That is';
  const earlier = dayCount === 1 ? 'all of yesterday' : `in the ${dayCount} days before`;
  const ratio = tokenCount / earlierTokenCount;
  if (Math.abs(ratio - 1) < SAME_WITHIN_SHARE) return `${start} about as much as ${earlier}.`;
  if (ratio < 1) return `${start} ${formatShare(1 - ratio)} less than ${earlier}.`;
  if (ratio < 2) return `${start} ${formatShare(ratio - 1)} more than ${earlier}.`;
  return `${start} ${formatTokens(ratio)} times as much as ${earlier}.`;
}

function writeList(label: string, groups: UsageGroup[]): string {
  if (groups.length === 0) return '';
  const rows = groups
    .slice(0, MOST_COPIED_ROWS)
    .map(
      ({ name, project, tokenCount, share }) =>
        `- ${name}${project === null ? '' : ` (${project})`}: ${formatTokens(tokenCount)}, ${formatShare(share)}`,
    );
  const hiddenCount = groups.length - rows.length;
  return [label, ...rows, ...(hiddenCount > 0 ? [`- and ${hiddenCount} more`] : [])].join('\n');
}

function countAnswers(answerCount: number): string {
  return answerCount === 1 ? '1 answer' : `${formatExactly(answerCount)} answers`;
}

function startWithCapital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
