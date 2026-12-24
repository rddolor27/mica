import type { ModelEntry, PeakHours, Pricing } from '../../shared/models.ts';
import type { ProviderInfo, ProviderNeed } from '../../shared/settings.ts';

const priceFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
  trailingZeroDisplay: 'stripIfInteger',
});

const clockFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export function describeModel(model: ModelEntry): string {
  return [describePlaceAndPrice(model), describeWebSearch(model)].filter(Boolean).join(' ');
}

function describeWebSearch({ webSearch, usesPlan }: ModelEntry): string {
  if (!webSearch) return '';
  if (usesPlan) return 'Can search the web.';
  const price = priceFormat.format(webSearch.usdPerSearch);
  return webSearch.usdPerSearch > 0
    ? `Can search the web, for ${price} a search plus the text it reads.`
    : 'Pretends to search the web.';
}

function describePlaceAndPrice({ runsLocally, usesPlan, pricing }: ModelEntry): string {
  if (usesPlan) return 'In the cloud, with your own plan. It has no price for each use.';
  const place = runsLocally ? 'On this computer' : 'In the cloud';
  if (!pricing) return `${place}. Free.`;
  const { inputUsdPerMillion, outputUsdPerMillion, peakHours } = pricing;
  const price = `${place}. ${formatPrices(inputUsdPerMillion, outputUsdPerMillion)} per million tokens.`;
  return [price, ...describeLongRequests(pricing), ...peakHours.map(describePeakHours)].join(' ');
}

function describeLongRequests(pricing: Pricing): string[] {
  const { inputUsdPerMillion, outputUsdPerMillion, longRequests } = pricing;
  if (!longRequests) return [];
  const { aboveInputTokens, inputPriceMultiplier, outputPriceMultiplier } = longRequests;
  const prices = formatPrices(
    inputUsdPerMillion * inputPriceMultiplier,
    outputUsdPerMillion * outputPriceMultiplier,
  );
  return [`When it reads over ${aboveInputTokens.toLocaleString('en-US')} tokens at once: ${prices}.`];
}

function formatPrices(inputUsd: number, outputUsd: number): string {
  return `${priceFormat.format(inputUsd)} in / ${priceFormat.format(outputUsd)} out`;
}

const READY_TEXTS: Record<ProviderNeed, string> = {
  key: 'Key set',
  signIn: 'Signed in',
  nothing: 'No key needed',
};

export function describeReadiness({ needs, setupProblem }: ProviderInfo): string {
  if (!setupProblem) return READY_TEXTS[needs];
  return needs === 'key'
    ? `Key not set. ${setupProblem} Then start the app again.`
    : setupProblem;
}

export function describeSetupProblem(provider: ProviderInfo): string {
  return provider.setupProblem === null ? '' : describeReadiness(provider);
}

export function describeCheckCost(costUsd: number, usesPlan: boolean): string {
  if (usesPlan) return 'It used a little of your plan.';
  if (costUsd === 0) return 'It cost nothing.';
  const cost = costUsd.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumSignificantDigits: 2,
  });
  return `It cost about ${cost}.`;
}

function describePeakHours({ startsAtUtc, endsAtUtc, priceMultiplier }: PeakHours): string {
  const start = toLocalClock(startsAtUtc);
  const end = toLocalClock(endsAtUtc);
  return `From ${start} to ${end} your time: ${priceMultiplier} times this price.`;
}

function toLocalClock(clockUtc: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return clockFormat.format(new Date(`${today}T${clockUtc}:00Z`));
}
