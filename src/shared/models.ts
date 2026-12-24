export type PeakHours = {
  weekdaysUtc: number[];
  startsAtUtc: string;
  endsAtUtc: string;
  priceMultiplier: number;
};

export type LongRequestPrice = {
  aboveInputTokens: number;
  inputPriceMultiplier: number;
  outputPriceMultiplier: number;
};

export type Pricing = {
  inputUsdPerMillion: number;
  cachedInputUsdPerMillion: number;
  cacheWriteUsdPerMillion: number;
  outputUsdPerMillion: number;
  peakHours: PeakHours[];
  longRequests?: LongRequestPrice;
  sourceUrl: string;
  checkedOn: string;
};

export type WebSearchPrice = { usdPerSearch: number; reservedInputTokens: number };

export type ModelEntry = {
  id: string;
  label: string;
  providerId: string;
  providerModelId: string;
  runsLocally: boolean;
  usesPlan: boolean;
  contextTokens: number | null;
  maxOutputTokens: number;
  pricing: Pricing | null;
  webSearch: WebSearchPrice | null;
  note: string;
};
