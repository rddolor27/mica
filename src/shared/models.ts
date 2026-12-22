export type PeakHours = {
  weekdaysUtc: number[];
  startsAtUtc: string;
  endsAtUtc: string;
  priceMultiplier: number;
};

export type Pricing = {
  inputUsdPerMillion: number;
  cachedInputUsdPerMillion: number;
  cacheWriteUsdPerMillion: number;
  outputUsdPerMillion: number;
  peakHours: PeakHours[];
  sourceUrl: string;
  checkedOn: string;
};

export type ModelEntry = {
  id: string;
  label: string;
  providerId: string;
  providerModelId: string;
  runsLocally: boolean;
  contextTokens: number;
  maxOutputTokens: number;
  pricing: Pricing | null;
  note: string;
};
