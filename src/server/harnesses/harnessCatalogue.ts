import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSchemaProblem, type JsonSchema } from '../schema.ts';
import { claudeCode } from './claude-code/claudeCode.ts';
import { codex } from './codex/codex.ts';
import type { Harness, HarnessConnection, HarnessFacts } from './harness.ts';

const CONNECTIONS: Record<string, HarnessConnection> = { 'claude-code': claudeCode, codex };

const text: JsonSchema = { type: 'string', minLength: 1 };

const factsSchema: JsonSchema = {
  type: 'object',
  properties: {
    label: text,
    command: text,
    strength: text,
    howToInstall: text,
    howToSignIn: text,
    howToUpdate: text,
    websiteUrl: text,
    sourceUrl: text,
    checkedOn: text,
    modelLimits: {
      type: 'object',
      properties: { contextTokens: { type: 'integer' }, maxOutputTokens: { type: 'integer' } },
      required: ['contextTokens', 'maxOutputTokens'],
      additionalProperties: false,
    },
    modelVersions: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: { name: text, description: text, minProgramVersion: text },
        required: ['name', 'description'],
        additionalProperties: false,
      },
    },
  },
  required: [
    'label',
    'command',
    'strength',
    'howToInstall',
    'howToSignIn',
    'websiteUrl',
    'sourceUrl',
    'checkedOn',
  ],
  additionalProperties: false,
};

export function loadHarnesses(): Harness[] {
  return Object.entries(CONNECTIONS).map(([id, connection]) => ({
    id,
    ...readFacts(join(import.meta.dirname, id, 'harness.json')),
    ...connection,
  }));
}

function readFacts(filePath: string): HarnessFacts {
  const facts: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  const problem = findSchemaProblem(facts, factsSchema, filePath);
  if (problem) throw new Error(problem);
  return facts as HarnessFacts;
}
