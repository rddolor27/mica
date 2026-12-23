import { isRecord, isRecordList, isTokenCount, type JsonRecord } from '../providers/answerParts.ts';
import { findErrorDetail } from '../providers/http.ts';
import { getLocally, type LocalResponse } from '../providers/localHttp.ts';
import type { Engine, EngineApi } from './engineCatalogue.ts';

export type ServedModel = { name: string; contextTokens: number | null };

export type EngineAnswer =
  | { state: 'running'; address: string; models: ServedModel[] }
  | { state: 'starting' }
  | { state: 'silent' };

type ModelList = {
  path: string;
  read(value: JsonRecord, engine: Engine): ServedModel[] | 'starting' | null;
};

const LOADING_STATUSES: unknown[] = ['starting', 'loading'];

const MODEL_LISTS: Record<EngineApi, ModelList> = {
  ollama: { path: '/api/tags', read: readOllamaModels },
  lmStudio: { path: '/api/v1/models', read: readLmStudioModels },
  openAi: { path: '/v1/models', read: readOpenAiModels },
};

export async function askForModels(
  engine: Engine,
  timeLimitMs: number,
  stopSignal?: AbortSignal,
): Promise<EngineAnswer> {
  const timeLimit = AbortSignal.timeout(timeLimitMs);
  const signal = stopSignal ? AbortSignal.any([stopSignal, timeLimit]) : timeLimit;
  const answers = await Promise.all(
    [engine.address, ...(engine.otherAddresses ?? [])].map((address) =>
      askAddress(engine, address, signal),
    ),
  );
  stopSignal?.throwIfAborted();
  return (
    answers.find(({ state }) => state === 'running') ??
    answers.find(({ state }) => state === 'starting') ?? { state: 'silent' }
  );
}

async function askAddress(
  engine: Engine,
  address: string,
  signal: AbortSignal,
): Promise<EngineAnswer> {
  const { path, read } = MODEL_LISTS[engine.api];
  try {
    const response = await getLocally(address + path, signal);
    if (isStillLoading(response)) return { state: 'starting' };
    const { status, value } = response;
    const models = status === 200 && isRecord(value) ? read(value, engine) : null;
    if (models === 'starting') return { state: 'starting' };
    return models ? { state: 'running', address, models } : { state: 'silent' };
  } catch {
    return { state: 'silent' };
  }
}

function isStillLoading({ status, value }: LocalResponse): boolean {
  return status === 503 && /loading/i.test(findErrorDetail(value));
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

function readOpenAiModels(
  { data }: JsonRecord,
  { modelOwner }: Engine,
): ServedModel[] | 'starting' | null {
  if (!isRecordList(data) || !data.some(({ owned_by: owner }) => owner === modelOwner)) return null;
  const loadedModels = data.filter(
    ({ status }) => !isRecord(status) || !LOADING_STATUSES.includes(status.value),
  );
  if (loadedModels.length === 0) return 'starting';
  return loadedModels.flatMap(({ id, context_length, max_model_len, meta }) =>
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
