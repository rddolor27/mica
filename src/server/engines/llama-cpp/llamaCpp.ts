import { isRecord } from '../../providers/shared/answerParts.ts';
import { findErrorDetail } from '../../providers/shared/http.ts';
import { createChatEngine } from '../shared/chatEngine.ts';
import type { LocalResponse } from '../shared/localHttp.ts';
import { readOpenAiModelList } from '../shared/openAiModelList.ts';

export const llamaCpp = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response) =>
    isLoadingModel(response)
      ? 'starting'
      : readOpenAiModelList(response, {
          owner: 'llamacpp',
          readContext: ({ meta }) => isRecord(meta) && meta.n_ctx,
          requestFields: { chat_template_kwargs: { enable_thinking: false } },
        }),
  tooLongSign: /context size/i,
});

function isLoadingModel({ status, value }: LocalResponse): boolean {
  return status === 503 && /loading/i.test(findErrorDetail(value));
}
