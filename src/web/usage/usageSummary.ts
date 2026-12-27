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
  formatExactly,
  type Grouping,
  groupRecords,
  type ModelLabels,
  TOKEN_KINDS,
  type UsageGroup,
} from './usageParts.ts';
import { chooseEarlierRecords, chooseRecords, type TimeSpan } from './usageTime.ts';

export type UsageChoice = {
  records: TokenRecord[];
  modelLabels: ModelLabels;
  modelsName: string | null;
  span: TimeSpan;
};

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

export function summarizeUsage({
  records,
  modelLabels,
  modelsName,
  span,
}: UsageChoice): string[] {
  const chosen = chooseRecords(records, span);
  const total = addUpTokens(chosen);
  const tokenCount = countAllTokens(total);
  if (tokenCount === 0) return describeAnswersWithoutTokens(total.answerCount, span, modelsName);
  const earlierTokenCount = countAllTokens(addUpTokens(chooseEarlierRecords(records, span)));
  return [
    `${span.opening} Mica used ${formatTokens(tokenCount)} tokens${nameModels('with', modelsName)} in ${countAnswers(total.answerCount)}.`,
    describeChange(tokenCount, earlierTokenCount, span),
    describeBiggest(
      groupRecords(chosen, BY_AGENT_IN_SENTENCE, modelLabels),
      groupRecords(chosen, BY_MODEL, modelLabels),
    ),
    describeCache(total.cachedInputTokens / tokenCount),
  ].filter((sentence) => sentence !== null);
}

export function writeUsageAsText(choice: UsageChoice): string {
  const { records, modelLabels, modelsName, span } = choice;
  const chosen = chooseRecords(records, span);
  const dates = dateFormat.formatRange(span.firstDay, span.lastDay);
  const title = `Token usage in Mica${nameModels('with', modelsName)}, ${dates}`;
  if (chosen.length === 0) return `${title}\n\nNo answers.`;
  const total = addUpTokens(chosen);
  const totals = [
    `All tokens: ${formatExactly(countAllTokens(total))}`,
    ...TOKEN_KINDS.map(
      ({ label, countTokens }) => `${label}: ${formatExactly(countTokens(total))}`,
    ),
    `Answers: ${formatExactly(total.answerCount)}`,
    `Cost: ${formatUsd(total.costUsd)}`,
    ...(total.uncountedCount > 0 ? [describeUncounted(total.uncountedCount)] : []),
  ];
  return [
    title,
    summarizeUsage(choice).join(' '),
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

function nameModels(joiningWord: string, modelsName: string | null): string {
  return modelsName === null ? '' : ` ${joiningWord} ${modelsName}`;
}

function describeAnswersWithoutTokens(
  answerCount: number,
  { opening }: TimeSpan,
  modelsName: string | null,
): string[] {
  return answerCount === 0
    ? []
    : [
        `${opening} Mica got ${countAnswers(answerCount)}${nameModels('from', modelsName)}, but the model reported no tokens.`,
        'The fake model never uses any.',
      ];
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
  { comparison }: TimeSpan,
): string | null {
  if (comparison === null || earlierTokenCount === 0) return null;
  const { start, earlier } = comparison;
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
