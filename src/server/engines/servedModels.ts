import { isRecord, isRecordList, isTokenCount, type JsonRecord } from '../providers/answerParts.ts';
import { getLocally } from '../providers/localHttp.ts';
import type { Engine, EngineApi } from './engineCatalogue.ts';

export type ServedModel = { name: string; contextTokens: number | null };

type ModelList = {
  path: string;
  read(value: JsonRecord, engine: Engine): ServedModel[] | null;
};

const MODEL_LISTS: Record<EngineApi, ModelList> = {
  ollama: { path: '/api/tags', read: readOllamaModels },
  lmStudio: { path: '/api/v1/models', read: readLmStudioModels },
  openAi: { path: '/v1/models', read: readOpenAiModels },
};

export async function readServedModels(
  engine: Engine,
  timeLimitMs: number,
  stopSignal?: AbortSignal,
): Promise<ServedModel[] | null> {
  const timeLimit = AbortSignal.timeout(timeLimitMs);
  const signal = stopSignal ? AbortSignal.any([stopSignal, timeLimit]) : timeLimit;
  const { path, read } = MODEL_LISTS[engine.api];
  try {
    const { status, value } = await getLocally(engine.address + path, signal);
    return status === 200 && isRecord(value) ? read(value, engine) : null;
  } catch (error) {
    if (stopSignal?.aborted) throw error;
    return null;
  }
}

function readOllamaModels({ models }: JsonRecord): ServedModel[] | null {
  if (!isRecordList(models)) return null;
  return models.flatMap(({ name }) =>
    typeof name === 'string' ? [{ name, contextTokens: null }] : [],
  );
}

function readLmStudioModels({ models }: JsonRecord): ServedModel[] | null {
  if (!isRecordList(models)) return null;
  return models
    .filter(({ type }) => type === 'llm')
    .flatMap(({ loaded_instances: instances }) => (isRecordList(instances) ? instances : []))
    .flatMap(({ id, config }) =>
      typeof id === 'string'
        ? [{ name: id, contextTokens: readTokenLimit(isRecord(config) && config.context_length) }]
        : [],
    );
}

function readOpenAiModels({ data }: JsonRecord, { modelOwner }: Engine): ServedModel[] | null {
  if (!isRecordList(data) || !data.some(({ owned_by: owner }) => owner === modelOwner)) return null;
  return data.flatMap(({ id, context_length, max_model_len, meta }) =>
    typeof id === 'string'
      ? [
          {
            name: id,
            contextTokens: readTokenLimit(
              context_length ?? max_model_len ?? (isRecord(meta) && meta.n_ctx),
            ),
          },
        ]
      : [],
  );
}

function readTokenLimit(value: unknown): number | null {
  return isTokenCount(value) && value > 0 ? value : null;
}
