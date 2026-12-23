import { isRecord, isRecordList } from '../providers/answerParts.ts';
import type { ModelListReading } from './engine.ts';
import { createChatEngine } from './shared/chatEngine.ts';
import { readBody, type LocalResponse } from './shared/localHttp.ts';
import { readTokenLimit } from './shared/servedModels.ts';

export const lmStudio = createChatEngine({
  modelListPath: '/api/v1/models',
  readModelList: readLoadedModels,
  tooLongSign: /context/i,
});

function readLoadedModels(response: LocalResponse): ModelListReading {
  if (response.status === 401) return 'asksForKey';
  const models = readBody(response)?.models;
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
