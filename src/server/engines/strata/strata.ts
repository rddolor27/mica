import { createChatEngine } from '../shared/chatEngine.ts';
import { readBody, type LocalResponse } from '../shared/localHttp.ts';
import { readOpenAiModelList } from '../shared/openAiModelList.ts';

const DESKTOP_APP_PORT = '47831';

export const strata = createChatEngine({
  modelListPath: '/v1/models',
  readModelList: (response, address) =>
    isDesktopAppWithoutModel(response, address)
      ? []
      : readOpenAiModelList(response, {
          owner: 'strata',
          readContext: (row) => row.context_length,
        }),
  tooLongSign: /context window/i,
  sendsAnswerInPieces: true,
});

function isDesktopAppWithoutModel(response: LocalResponse, address: string): boolean {
  const rows = readBody(response)?.data;
  return new URL(address).port === DESKTOP_APP_PORT && Array.isArray(rows) && rows.length === 0;
}
