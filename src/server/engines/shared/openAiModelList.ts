import { isRecordList, type JsonRecord } from '../../providers/answerParts.ts';
import type { ModelListReading } from '../engine.ts';
import { readBody, type LocalResponse } from './localHttp.ts';
import { readTokenLimit } from './servedModels.ts';

type OwnRows = {
  owner: string;
  readContext(row: JsonRecord): unknown;
  isLoading?(row: JsonRecord): boolean;
};

export function readOpenAiModelList(
  response: LocalResponse,
  { owner, readContext, isLoading = () => false }: OwnRows,
): ModelListReading {
  const rows = readBody(response)?.data;
  if (!isRecordList(rows) || !rows.some(({ owned_by: rowOwner }) => rowOwner === owner)) return null;
  const loadedRows = rows.filter((row) => !isLoading(row));
  if (loadedRows.length === 0) return 'starting';
  return loadedRows.flatMap((row) =>
    typeof row.id === 'string'
      ? [{ name: row.id, contextTokens: readTokenLimit(readContext(row)) }]
      : [],
  );
}
