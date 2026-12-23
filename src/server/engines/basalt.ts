import { isRecord } from '../providers/answerParts.ts';
import { createChatEngine } from './shared/chatEngine.ts';
import { readOpenAiModelList } from './shared/openAiModelList.ts';

const LOADING_STATUSES: unknown[] = ['starting', 'loading'];

export const basalt = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    readOpenAiModelList(response, {
      owner: 'basalt',
      readContext: (row) => row.context_length,
      isLoading: ({ status }) => isRecord(status) && LOADING_STATUSES.includes(status.value),
    }),
  tooLongSign: /context window/i,
});
