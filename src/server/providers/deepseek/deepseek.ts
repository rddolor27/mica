import type { Usage } from '../../../shared/events.ts';
import type { ModelProvider, ModelRequest } from '../../model.ts';
import { readApiKey } from '../../secrets.ts';
import { isRecord, isTokenCount } from '../shared/answerParts.ts';
import { buildChatParts, readChatReply } from '../shared/chatFormat.ts';
import { postJson } from '../shared/http.ts';

const LABEL = 'DeepSeek';
const KEY_NAME = 'DEEPSEEK_API_KEY';
const MISSING_KEY_TEXT = `Set ${KEY_NAME} in the .env file.`;
const CHAT_URL = 'https://api.deepseek.com/chat/completions';
const THINKING_EFFORT = 'low';

const INTERRUPTION_TEXTS = new Map([
  [
    'insufficient_system_resource',
    `${LABEL} stopped halfway because its servers are too busy. Try again in a few minutes.`,
  ],
  ['aborted', `${LABEL} broke off its answer. Try again.`],
]);

const answerReader = { label: LABEL, readUsage, interruptionTexts: INTERRUPTION_TEXTS };

export function createDeepSeekProvider(): ModelProvider {
  return {
    id: 'deepseek',
    label: LABEL,
    isFake: false,
    keyName: KEY_NAME,
    findSetupProblem: () => (readApiKey(KEY_NAME) ? null : MISSING_KEY_TEXT),
    async requestReply(request) {
      const apiKey = readApiKey(KEY_NAME);
      if (!apiKey) return { ok: false, kind: 'notSetUp', message: MISSING_KEY_TEXT };
      const response = await postJson({
        providerLabel: LABEL,
        url: CHAT_URL,
        headers: { Authorization: `Bearer ${apiKey}` },
        body: buildChatRequest(request),
        signal: request.signal,
      });
      return response.ok ? readChatReply(response.value, answerReader) : response;
    },
  };
}

function buildChatRequest(request: ModelRequest) {
  return {
    model: request.model.providerModelId,
    ...buildChatParts(request),
    reasoning_effort: THINKING_EFFORT,
    max_tokens: request.maxOutputTokens,
  };
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const {
    prompt_cache_miss_tokens: inputTokens,
    prompt_cache_hit_tokens: cachedInputTokens,
    completion_tokens: outputTokens,
  } = usage;
  return isTokenCount(inputTokens) && isTokenCount(cachedInputTokens) && isTokenCount(outputTokens)
    ? { inputTokens, cachedInputTokens, cacheWriteTokens: 0, outputTokens }
    : null;
}
