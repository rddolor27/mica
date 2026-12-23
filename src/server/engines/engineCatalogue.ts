import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSchemaProblem, type JsonSchema } from '../schema.ts';
import { basalt } from './basalt/basalt.ts';
import type { EngineCatalogue, EngineConnection, EngineFacts, EngineLimits } from './engine.ts';
import { llamaCpp } from './llama-cpp/llamaCpp.ts';
import { lmStudio } from './lm-studio/lmStudio.ts';
import { ollama } from './ollama/ollama.ts';
import { splash } from './splash/splash.ts';
import { strata } from './strata/strata.ts';
import { vllm } from './vllm/vllm.ts';

const CONNECTIONS: Record<string, EngineConnection> = {
  ollama,
  'lm-studio': lmStudio,
  'llama-cpp': llamaCpp,
  basalt,
  strata,
  splash,
  vllm,
};

const THIS_COMPUTER = '127.0.0.1';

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

const factsSchema: JsonSchema = {
  type: 'object',
  properties: {
    label: text,
    address: text,
    otherAddresses: { type: 'array', items: text },
    runsOn: { type: 'array', minItems: 1, items: hardwareNeedSchema },
    strength: text,
    needs: text,
    howToStart: text,
    howToTurnOffKey: text,
    websiteUrl: text,
    sourceUrl: text,
    checkedOn: text,
  },
  required: [
    'label',
    'address',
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

const limitsSchema: JsonSchema = {
  type: 'object',
  properties: { minContextTokens: { type: 'integer' }, maxOutputTokens: { type: 'integer' } },
  required: ['minContextTokens', 'maxOutputTokens'],
  additionalProperties: false,
};

export function loadEngineCatalogue(): EngineCatalogue {
  const folder = import.meta.dirname;
  const limits = readChecked(join(folder, 'limits.json'), limitsSchema) as EngineLimits;
  const engines = Object.entries(CONNECTIONS).map(([id, connection]) => ({
    id,
    ...readFacts(join(folder, id, 'engine.json')),
    ...connection,
  }));
  return { ...limits, engines };
}

function readFacts(filePath: string): EngineFacts {
  const facts = readChecked(filePath, factsSchema) as EngineFacts;
  const isRemote = [facts.address, ...(facts.otherAddresses ?? [])].some(
    (url) => new URL(url).hostname !== THIS_COMPUTER,
  );
  if (isRemote) throw new Error(`${filePath}: ${facts.label} needs an address on ${THIS_COMPUTER}`);
  return facts;
}

function readChecked(filePath: string, schema: JsonSchema): unknown {
  const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  const problem = findSchemaProblem(value, schema, filePath);
  if (problem) throw new Error(problem);
  return value;
}
