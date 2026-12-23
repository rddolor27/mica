import { isRecord, isRecordList, type JsonRecord } from '../../providers/shared/answerParts.ts';
import type { ModelListReading, ServedModel } from '../engine.ts';
import { createChatEngine } from '../shared/chatEngine.ts';
import { readBody, type LocalResponse } from '../shared/localHttp.ts';
import { readTokenLimit } from '../shared/servedModels.ts';

export const lmStudio = createChatEngine({
  modelListPath: '/api/v1/models',
  readModelList: readLoadedModels,
  tooLongSign: /context (size|length)/i,
});

function readLoadedModels(response: LocalResponse): ModelListReading {
  if (response.status === 401) return 'asksForKey';
  const models = readBody(response)?.models;
  if (!isRecordList(models)) return null;
  return models
    .filter(({ type }) => type === 'llm')
    .flatMap(({ loaded_instances: instances, capabilities }) =>
      isRecordList(instances)
        ? instances.flatMap((instance) => readInstance(instance, capabilities))
        : [],
    );
}

function readInstance({ id, config }: JsonRecord, capabilities: unknown): ServedModel[] {
  if (typeof id !== 'string') return [];
  const contextTokens = readTokenLimit(isRecord(config) && config.context_length);
  return [
    {
      name: id,
      contextTokens,
      requestFields: canSkipThinking(capabilities) ? { reasoning_effort: 'none' } : {},
    },
  ];
}

function canSkipThinking(capabilities: unknown): boolean {
  if (!isRecord(capabilities) || !isRecord(capabilities.reasoning)) return false;
  const { allowed_options: options } = capabilities.reasoning;
  return Array.isArray(options) && (options.includes('off') || options.includes('none'));
}
