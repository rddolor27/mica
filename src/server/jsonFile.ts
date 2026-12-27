import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSchemaProblem, type JsonSchema } from './schema.ts';

export function readJsonFile<T>(folder: string, fileName: string, schema: JsonSchema): T {
  const content = parseJson(readFileSync(join(folder, fileName), 'utf8'), fileName);
  const problem = findSchemaProblem(content, schema, fileName);
  if (problem) throw new Error(problem);
  return content as T;
}

function parseJson(text: string, fileName: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${fileName}: ${(error as SyntaxError).message}`);
  }
}
