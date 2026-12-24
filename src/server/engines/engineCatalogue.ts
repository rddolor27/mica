import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSchemaProblem, type JsonSchema } from '../schema.ts';
import { basalt } from './basalt/basalt.ts';
import type {
  EngineCatalogue,
  EngineConnection,
  EngineFacts,
  EngineLimits,
  InstallRecipe,
} from './engine.ts';
import { llamaCpp } from './llama-cpp/llamaCpp.ts';
import { lmStudio } from './lm-studio/lmStudio.ts';
import { mica } from './mica/mica.ts';
import { ollama } from './ollama/ollama.ts';
import { splash } from './splash/splash.ts';
import { strata } from './strata/strata.ts';
import { vllm } from './vllm/vllm.ts';

const CONNECTIONS: Record<string, EngineConnection> = {
  mica,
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
    sleepsAfterMinutes: { type: 'integer', minimum: 1 },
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

const textList: JsonSchema = { type: 'array', items: text };

const commandProperties: Record<string, JsonSchema> = {
  program: text,
  arguments: textList,
  variables: {
    type: 'array',
    items: {
      type: 'object',
      properties: { name: text, value: text },
      required: ['name', 'value'],
      additionalProperties: false,
    },
  },
  pathFolders: textList,
};

const recipeSchema: JsonSchema = {
  type: 'object',
  properties: {
    platform: text,
    arch: text,
    files: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          id: text,
          what: text,
          url: text,
          sizeBytes: { type: 'integer', minimum: 1 },
          sha256: { type: 'string', minLength: 64, maxLength: 64 },
          licence: text,
          licenceUrl: text,
          unpack: {
            type: 'object',
            properties: { topFolders: { type: 'integer', minimum: 0 } },
            required: ['topFolders'],
            additionalProperties: false,
          },
          place: text,
          model: {
            type: 'object',
            properties: {
              name: text,
              minCardMb: { type: 'integer', minimum: 0 },
              minFreeCardMb: { type: 'integer', minimum: 0 },
            },
            required: ['name', 'minCardMb', 'minFreeCardMb'],
            additionalProperties: false,
          },
        },
        required: ['id', 'what', 'url', 'sizeBytes', 'sha256', 'licence', 'licenceUrl'],
        additionalProperties: false,
      },
    },
    notes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { place: text, text },
        required: ['place', 'text'],
        additionalProperties: false,
      },
    },
    prepare: {
      type: 'object',
      properties: { what: text, ...commandProperties },
      required: ['what', 'program', 'arguments'],
      additionalProperties: false,
    },
    start: {
      type: 'object',
      properties: commandProperties,
      required: ['program', 'arguments'],
      additionalProperties: false,
    },
    silentInstall: {
      type: 'object',
      properties: { arguments: textList },
      required: ['arguments'],
      additionalProperties: false,
    },
    sourceUrl: text,
    checkedOn: text,
  },
  required: ['platform', 'arch', 'files', 'sourceUrl', 'checkedOn'],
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
    recipe: readRecipeForThisComputer(join(folder, id, 'install.json')),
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

function readRecipeForThisComputer(filePath: string): InstallRecipe | null {
  if (!existsSync(filePath)) return null;
  const recipe = readChecked(filePath, recipeSchema) as InstallRecipe;
  const unsafeFile = recipe.files.find(({ url }) => !url.startsWith('https://'));
  if (unsafeFile) throw new Error(`${filePath}: ${unsafeFile.id} needs an https address`);
  return recipe.platform === process.platform && recipe.arch === process.arch ? recipe : null;
}

function readChecked(filePath: string, schema: JsonSchema): unknown {
  const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  const problem = findSchemaProblem(value, schema, filePath);
  if (problem) throw new Error(problem);
  return value;
}
