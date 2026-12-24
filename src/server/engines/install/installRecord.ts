import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseJson } from '../../providers/shared/answerParts.ts';
import { findSchemaProblem, type JsonSchema } from '../../schema.ts';
import type { RecipeFile } from '../engine.ts';

const RECORD_FILE = 'installed.json';

const recordSchema: JsonSchema = {
  type: 'object',
  properties: {
    checksums: { type: 'array', items: { type: 'string' } },
    isPrepared: { type: 'boolean' },
  },
  required: ['checksums', 'isPrepared'],
  additionalProperties: false,
};

export type InstallRecord = { checksums: string[]; isPrepared: boolean };

export function readInstallRecord(engineFolder: string): InstallRecord {
  const record = parseJson(readTextIfThere(join(engineFolder, RECORD_FILE)));
  return findSchemaProblem(record, recordSchema, RECORD_FILE) === null
    ? (record as InstallRecord)
    : { checksums: [], isPrepared: false };
}

export function saveInstallRecord(engineFolder: string, record: InstallRecord): void {
  writeFileSync(join(engineFolder, RECORD_FILE), JSON.stringify(record));
}

export function hasFile({ checksums }: InstallRecord, { sha256 }: RecipeFile): boolean {
  return checksums.includes(sha256);
}

function readTextIfThere(filePath: string): string {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  }
}
