import { createChatEngine } from '../shared/chatEngine.ts';
import { readOpenAiModelList } from '../shared/openAiModelList.ts';

export const splash = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    readOpenAiModelList(response, {
      owner: 'splash',
      readContext: (row) => row.context_length,
    }),
  tooLongSign: /context_length_exceeded|context window/i,
});
