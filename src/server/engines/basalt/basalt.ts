import { isRecord } from '../../providers/shared/answerParts.ts';
import { createChatEngine } from '../shared/chatEngine.ts';
import { readOpenAiModelList } from '../shared/openAiModelList.ts';

const LOADING_STATUSES: unknown[] = ['starting', 'loading'];

export const basalt = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    readOpenAiModelList(response, {
      owner: 'basalt',
      readContext: (row) => row.context_length,
      requestFields: { reasoning_effort: 'low' },
      isLoading: ({ status }) => isRecord(status) && LOADING_STATUSES.includes(status.value),
      readLoadProblem: ({ status }) => isRecord(status) && status.error,
    }),
  tooLongSign: /context window/i,
});
