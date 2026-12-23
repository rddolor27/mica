import type { RunEndReason, Usage } from '../shared/events.ts';
import { formatUsd, type Spending } from '../shared/goalView.ts';
import type { ModelEntry, PeakHours, Pricing } from '../shared/models.ts';
import type { SpendingLimits } from '../shared/settings.ts';
import type { RunProblem } from './agentLoop.ts';
import type { ModelErrorKind, ModelRequest, WebSearchRequest } from './model.ts';

const TOKENS_PER_PRICE = 1_000_000;
const MAX_TOKENS_PER_BYTE = 1;
const MAX_TOKENS_ADDED_BY_PROVIDER = 1000;

const NEVER_CHARGED: ModelErrorKind[] = [
  'notSetUp',
  'noConnection',
  'wrongKey',
  'noBalance',
  'rateLimited',
  'tooLong',
  'badRequest',
];

type CheckedLimit = {
  reason: RunEndReason;
  limitUsd: number;
  spending: Spending;
  limitedTo: string;
  spender: string;
  advice: string;
};

export function calculateCostUsd(model: ModelEntry, usage: Usage, time: Date): number {
  if (!model.pricing) return 0;
  const { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens } = usage;
  const allInputTokens = inputTokens + cachedInputTokens + cacheWriteTokens;
  const pricing = findRequestPricing(model.pricing, allInputTokens);
  const cost =
    inputTokens * pricing.inputUsdPerMillion +
    cachedInputTokens * pricing.cachedInputUsdPerMillion +
    cacheWriteTokens * pricing.cacheWriteUsdPerMillion +
    outputTokens * pricing.outputUsdPerMillion;
  return (cost / TOKENS_PER_PRICE) * findPriceMultiplier(pricing.peakHours, time);
}

export function estimateMaxCostUsd(
  request: ModelRequest,
  startTime: Date,
  latestEndTime: Date,
): number {
  const { model, maxOutputTokens } = request;
  const maxInputTokens = countMaxInputTokens(request);
  return estimateMaxTokenCostUsd(model, maxInputTokens, maxOutputTokens, startTime, latestEndTime);
}

export function calculateSearchCostUsd(
  model: ModelEntry,
  usage: Usage,
  searchCount: number,
  time: Date,
): number {
  return calculateCostUsd(model, usage, time) + searchCount * (model.webSearch?.usdPerSearch ?? 0);
}

export function estimateMaxSearchCostUsd(
  { model, maxSearches, maxOutputTokens }: WebSearchRequest,
  startTime: Date,
  latestEndTime: Date,
): number {
  if (!model.webSearch) return 0;
  const { usdPerSearch, reservedInputTokens } = model.webSearch;
  return (
    maxSearches * usdPerSearch +
    estimateMaxTokenCostUsd(model, reservedInputTokens, maxOutputTokens, startTime, latestEndTime)
  );
}

function estimateMaxTokenCostUsd(
  model: ModelEntry,
  maxInputTokens: number,
  maxOutputTokens: number,
  startTime: Date,
  latestEndTime: Date,
): number {
  if (!model.pricing) return 0;
  const pricing = findRequestPricing(model.pricing, maxInputTokens);
  const highestInputPrice = Math.max(
    pricing.inputUsdPerMillion,
    pricing.cachedInputUsdPerMillion,
    pricing.cacheWriteUsdPerMillion,
  );
  const cost =
    maxInputTokens * highestInputPrice + maxOutputTokens * pricing.outputUsdPerMillion;
  const highestMultiplier = Math.max(
    findPriceMultiplier(pricing.peakHours, startTime),
    findPriceMultiplier(pricing.peakHours, latestEndTime),
  );
  return (cost / TOKENS_PER_PRICE) * highestMultiplier;
}

export type LimitProblem = RunProblem & { canPass: boolean };

export function canFailedCallCost(kind: ModelErrorKind): boolean {
  return !NEVER_CHARGED.includes(kind);
}

export function findLimitProblem(
  maxCostUsd: number,
  limits: SpendingLimits,
  goalSpending: Spending,
  daySpending: Spending,
): LimitProblem | null {
  if (maxCostUsd === 0) return null;
  const checkedLimits: CheckedLimit[] = [
    {
      reason: 'goalBudget',
      limitUsd: limits.perGoalUsd,
      spending: goalSpending,
      limitedTo: 'one idea',
      spender: 'This idea has',
      advice: 'To go on, raise the limit in Settings and press Continue.',
    },
    {
      reason: 'dayBudget',
      limitUsd: limits.perDayUsd,
      spending: daySpending,
      limitedTo: 'one day',
      spender: 'Today, all ideas together have',
      advice:
        'To go on, raise the limit in Settings and press Continue, or press Continue tomorrow.',
    },
  ];
  const isPassed = ({ limitUsd, spending }: CheckedLimit, openCallsMaxCostUsd: number) =>
    spending.costUsd + spending.unconfirmedCostUsd + openCallsMaxCostUsd + maxCostUsd > limitUsd;
  const lastingLimit = checkedLimits.find((limit) => isPassed(limit, 0));
  const reached =
    lastingLimit ??
    checkedLimits.find((limit) => isPassed(limit, limit.spending.openCallsMaxCostUsd));
  if (!reached) return null;
  return {
    reason: reached.reason,
    message: describeReachedLimit(reached, maxCostUsd),
    canPass: !lastingLimit,
  };
}

function describeReachedLimit(reached: CheckedLimit, maxCostUsd: number): string {
  return [
    `The work stopped before it could pass your limit of ${formatUsd(reached.limitUsd)} for ${reached.limitedTo}.`,
    `${reached.spender} cost ${formatUsd(reached.spending.costUsd)}.`,
    ...describeUncertainSpending(reached.spending),
    `The next step can cost up to ${formatUsd(maxCostUsd)}.`,
    reached.advice,
  ].join(' ');
}

function describeUncertainSpending(spending: Spending): string[] {
  const { unconfirmedCostUsd, openCallsMaxCostUsd } = spending;
  return [
    unconfirmedCostUsd > 0 &&
      `Stopped or failed steps may have cost up to ${formatUsd(unconfirmedCostUsd)} more.`,
    openCallsMaxCostUsd > 0 &&
      `The steps that are running now can cost up to ${formatUsd(openCallsMaxCostUsd)} more.`,
  ].filter((sentence) => sentence !== false);
}

function countMaxInputTokens({ instructions, messages, tools }: ModelRequest): number {
  const sentMessages = messages.map((message) =>
    message.role === 'assistant' ? (message.raw ?? message) : message,
  );
  const sentText = JSON.stringify({ instructions, messages: sentMessages, tools });
  return Buffer.byteLength(sentText) * MAX_TOKENS_PER_BYTE + MAX_TOKENS_ADDED_BY_PROVIDER;
}

function findRequestPricing(pricing: Pricing, allInputTokens: number): Pricing {
  const { longRequests } = pricing;
  if (!longRequests || allInputTokens <= longRequests.aboveInputTokens) return pricing;
  const { inputPriceMultiplier, outputPriceMultiplier } = longRequests;
  return {
    ...pricing,
    inputUsdPerMillion: pricing.inputUsdPerMillion * inputPriceMultiplier,
    cachedInputUsdPerMillion: pricing.cachedInputUsdPerMillion * inputPriceMultiplier,
    cacheWriteUsdPerMillion: pricing.cacheWriteUsdPerMillion * inputPriceMultiplier,
    outputUsdPerMillion: pricing.outputUsdPerMillion * outputPriceMultiplier,
  };
}

function findPriceMultiplier(peakHours: PeakHours[], time: Date): number {
  const clock = time.toISOString().slice(11, 16);
  const currentPeak = peakHours.find(
    ({ weekdaysUtc, startsAtUtc, endsAtUtc }) =>
      weekdaysUtc.includes(time.getUTCDay()) && clock >= startsAtUtc && clock < endsAtUtc,
  );
  return currentPeak?.priceMultiplier ?? 1;
}
