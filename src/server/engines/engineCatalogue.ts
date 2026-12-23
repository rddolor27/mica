import { readFileSync } from 'node:fs';
import { findSchemaProblem, type JsonSchema } from '../schema.ts';

const THIS_COMPUTER = '127.0.0.1';

export type HardwareNeed = {
  platform: string;
  arch: string;
  minSystemVersion?: string;
  minAppleChip?: number;
  nvidia?: { minComputeCapability: string; minDriverVersion: string };
};

export type EngineApi = 'ollama' | 'lmStudio' | 'openAi';

export type Engine = {
  id: string;
  label: string;
  address: string;
  otherAddresses?: string[];
  api: EngineApi;
  modelOwner?: string;
  runsOn: HardwareNeed[];
  strength: string;
  needs: string;
  howToStart: string;
  websiteUrl: string;
  sourceUrl: string;
  checkedOn: string;
};

export type EngineCatalogue = {
  minContextTokens: number;
  maxOutputTokens: number;
  engines: Engine[];
};

const text: JsonSchema = { type: 'string', minLength: 1 };

const hardwareNeedSchema: JsonSchema = {
  type: 'object',
  properties: {
    platform: text,
    arch: text,
    minSystemVersion: text,
    minAppleChip: { type: 'integer' },
    nvidia: {
      type: 'object',
      properties: { minComputeCapability: text, minDriverVersion: text },
      required: ['minComputeCapability', 'minDriverVersion'],
      additionalProperties: false,
    },
  },
  required: ['platform', 'arch'],
  additionalProperties: false,
};

const engineSchema: JsonSchema = {
  type: 'object',
  properties: {
    id: text,
    label: text,
    address: text,
    otherAddresses: { type: 'array', items: text },
    api: { type: 'string', enum: ['ollama', 'lmStudio', 'openAi'] },
    modelOwner: text,
    runsOn: { type: 'array', minItems: 1, items: hardwareNeedSchema },
    strength: text,
    needs: text,
    howToStart: text,
    websiteUrl: text,
    sourceUrl: text,
    checkedOn: text,
  },
  required: [
    'id',
    'label',
    'address',
    'api',
    'runsOn',
    'strength',
    'needs',
    'howToStart',
    'websiteUrl',
    'sourceUrl',
    'checkedOn',
  ],
  additionalProperties: false,
};

const catalogueSchema: JsonSchema = {
  type: 'object',
  properties: {
    minContextTokens: { type: 'integer' },
    maxOutputTokens: { type: 'integer' },
    engines: { type: 'array', items: engineSchema },
  },
  required: ['minContextTokens', 'maxOutputTokens', 'engines'],
  additionalProperties: false,
};

export function loadEngineCatalogue(filePath: string): EngineCatalogue {
  const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  const problem = findSchemaProblem(value, catalogueSchema, 'engines.json');
  if (problem) throw new Error(problem);
  const catalogue = value as EngineCatalogue;
  const remote = catalogue.engines.find(({ address, otherAddresses = [] }) =>
    [address, ...otherAddresses].some((url) => new URL(url).hostname !== THIS_COMPUTER),
  );
  if (remote) throw new Error(`engines.json: ${remote.label} needs an address on ${THIS_COMPUTER}`);
  return catalogue;
}
