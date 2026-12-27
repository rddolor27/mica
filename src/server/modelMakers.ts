import { readFileSync } from 'node:fs';
import type { ModelMaker } from '../shared/modelMakers.ts';
import { findSchemaProblem, type JsonSchema } from './schema.ts';

const text: JsonSchema = { type: 'string', minLength: 1 };

const makersSchema: JsonSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      name: text,
      words: { type: 'array', minItems: 1, items: text },
      families: { type: 'array', items: text },
    },
    required: ['name', 'words', 'families'],
    additionalProperties: false,
  },
};

export function loadModelMakers(): ModelMaker[] {
  const makers: unknown = JSON.parse(
    readFileSync(new URL('modelMakers.json', import.meta.url), 'utf8'),
  );
  const problem = findSchemaProblem(makers, makersSchema, 'modelMakers.json');
  if (problem) throw new Error(problem);
  return makers as ModelMaker[];
}
