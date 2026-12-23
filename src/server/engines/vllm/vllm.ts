import { createChatEngine } from '../shared/chatEngine.ts';
import { readOpenAiModelList } from '../shared/openAiModelList.ts';

export const vllm = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    readOpenAiModelList(response, {
      owner: 'vllm',
      readContext: (row) => row.max_model_len,
    }),
  tooLongSign: /maximum context length/i,
});
