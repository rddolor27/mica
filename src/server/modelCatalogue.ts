import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModelEntry } from '../shared/models.ts';
import { findSchemaProblem, type JsonSchema } from './schema.ts';

const MODEL_FILES = '{providers,engines,harnesses}/*/models.json';

const text: JsonSchema = { type: 'string', minLength: 1 };
const amount: JsonSchema = { type: 'number' };

const peakHoursSchema: JsonSchema = {
  type: 'object',
  properties: {
    weekdaysUtc: { type: 'array', minItems: 1, items: { type: 'integer' } },
    startsAtUtc: text,
    endsAtUtc: text,
    priceMultiplier: amount,
  },
  required: ['weekdaysUtc', 'startsAtUtc', 'endsAtUtc', 'priceMultiplier'],
  additionalProperties: false,
};

const longRequestSchema: JsonSchema = {
  type: 'object',
  properties: {
    aboveInputTokens: { type: 'integer' },
    inputPriceMultiplier: amount,
    outputPriceMultiplier: amount,
  },
  required: ['aboveInputTokens', 'inputPriceMultiplier', 'outputPriceMultiplier'],
  additionalProperties: false,
};

const pricingSchema: JsonSchema = {
  type: 'object',
  properties: {
    inputUsdPerMillion: amount,
    cachedInputUsdPerMillion: amount,
    cacheWriteUsdPerMillion: amount,
    outputUsdPerMillion: amount,
    peakHours: { type: 'array', items: peakHoursSchema },
    longRequests: longRequestSchema,
    sourceUrl: text,
    checkedOn: text,
  },
  required: [
    'inputUsdPerMillion',
    'cachedInputUsdPerMillion',
    'cacheWriteUsdPerMillion',
    'outputUsdPerMillion',
    'peakHours',
    'sourceUrl',
    'checkedOn',
  ],
  additionalProperties: false,
};

const webSearchSchema: JsonSchema = {
  type: 'object',
  properties: { usdPerSearch: amount, reservedInputTokens: { type: 'integer' } },
  required: ['usdPerSearch', 'reservedInputTokens'],
  additionalProperties: false,
};

const catalogueSchema: JsonSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      id: text,
      label: text,
      providerId: text,
      providerModelId: text,
      runsLocally: { type: 'boolean' },
      usesPlan: { type: 'boolean' },
      contextTokens: { type: 'integer' },
      maxOutputTokens: { type: 'integer' },
      pricing: pricingSchema,
      webSearch: webSearchSchema,
      note: { type: 'string' },
    },
    required: [
      'id',
      'label',
      'providerId',
      'providerModelId',
      'runsLocally',
      'contextTokens',
      'maxOutputTokens',
      'note',
    ],
    additionalProperties: false,
  },
};

type OptionalFacts = 'pricing' | 'webSearch' | 'usesPlan';

type CatalogueEntry = Omit<ModelEntry, OptionalFacts> & Partial<Pick<ModelEntry, OptionalFacts>>;

export function loadModelCatalogue(): Map<string, ModelEntry> {
  const catalogue = new Map<string, ModelEntry>();
  for (const fileName of globSync(MODEL_FILES, { cwd: import.meta.dirname }).sort()) {
    for (const model of readCatalogueFile(fileName)) {
      if (catalogue.has(model.id)) throw new Error(`${fileName}: ${model.id} is listed twice`);
      catalogue.set(model.id, model);
    }
  }
  return catalogue;
}

function readCatalogueFile(fileName: string): ModelEntry[] {
  const entries: unknown = JSON.parse(readFileSync(join(import.meta.dirname, fileName), 'utf8'));
  const problem = findSchemaProblem(entries, catalogueSchema, fileName);
  if (problem) throw new Error(problem);
  return (entries as CatalogueEntry[]).map((entry) => {
    const { pricing = null, webSearch = null, usesPlan = false } = entry;
    if (!entry.runsLocally && !usesPlan && !pricing) {
      throw new Error(`${fileName}: ${entry.id} runs in the cloud and needs a price`);
    }
    return { ...entry, pricing, webSearch, usesPlan };
  });
}
