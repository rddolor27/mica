import { cleanErrorDetail, isRecordList, type JsonRecord } from '../../providers/shared/answerParts.ts';
import type { ModelListReading } from '../engine.ts';
import { readBody, type LocalResponse } from './localHttp.ts';
import { readTokenLimit } from './servedModels.ts';

type OwnRows = {
  owner: string;
  readContext(row: JsonRecord): unknown;
  requestFields?: JsonRecord;
  isLoading?(row: JsonRecord): boolean;
  readLoadProblem?(row: JsonRecord): unknown;
};

export function readOpenAiModelList(
  response: LocalResponse,
  { owner, readContext, requestFields, isLoading, readLoadProblem }: OwnRows,
): ModelListReading {
  const rows = readBody(response)?.data;
  if (!isRecordList(rows) || !rows.some(({ owned_by: rowOwner }) => rowOwner === owner)) return null;
  if (isLoading && rows.every(isLoading)) return 'starting';
  return rows.flatMap((row) => {
    if (typeof row.id !== 'string') return [];
    const loadProblem = readLoadProblem?.(row);
    return {
      name: row.id,
      contextTokens: readTokenLimit(readContext(row)),
      requestFields,
      loadProblem: typeof loadProblem === 'string' ? cleanErrorDetail(loadProblem) : undefined,
    };
  });
}
