import { createChatEngine } from './shared/chatEngine.ts';
import { readOpenAiModelList } from './shared/openAiModelList.ts';

export const strata = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    readOpenAiModelList(response, {
      owner: 'strata',
      readContext: (row) => row.context_length,
    }),
  tooLongSign: /context window/i,
});
