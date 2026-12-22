import type { EndState, ToolCall, Usage } from '../../shared/events.ts';
import type { Message, ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../model.ts';
import { readApiKey } from '../secrets.ts';
import { isRecord, isTokenCount, parseToolArguments, type JsonRecord } from './answerParts.ts';
import { postJson } from './http.ts';

const LABEL = 'DeepSeek';
const KEY_NAME = 'DEEPSEEK_API_KEY';
const MISSING_KEY_TEXT = `Set ${KEY_NAME} in the .env file.`;
const CHAT_URL = 'https://api.deepseek.com/chat/completions';
const THINKING_EFFORT = 'low';

const END_STATES = new Map<string, EndState>([
  ['stop', 'finished'],
  ['tool_calls', 'toolCalls'],
  ['length', 'cutOff'],
  ['content_filter', 'refused'],
]);

const INTERRUPTION_TEXTS = new Map([
  [
    'insufficient_system_resource',
    `${LABEL} stopped halfway because its servers are too busy. Try again in a few minutes.`,
  ],
  ['aborted', `${LABEL} broke off its answer. Try again.`],
]);

type ChatAnswer = { finishReason: string; message: JsonRecord; text: string; usage: Usage };

export function createDeepSeekProvider(): ModelProvider {
  return {
    id: 'deepseek',
    label: LABEL,
    isFake: false,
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
      return response.ok ? readReply(response.value) : response;
    },
  };
}

function buildChatRequest({ model, instructions, messages, tools, maxOutputTokens }: ModelRequest) {
  return {
    model: model.providerModelId,
    messages: [{ role: 'system', content: instructions }, ...messages.flatMap(toChatMessages)],
    ...(tools.length > 0 && {
      tools: tools.map(({ name, description, inputSchema }) => ({
        type: 'function',
        function: { name, description, parameters: inputSchema },
      })),
    }),
    reasoning_effort: THINKING_EFFORT,
    max_tokens: maxOutputTokens,
  };
}

function toChatMessages(message: Message): unknown[] {
  switch (message.role) {
    case 'user':
      return [{ role: 'user', content: message.text }];
    case 'assistant':
      return [message.raw];
    case 'toolResults':
      return message.results.map(({ callId, text }) => ({
        role: 'tool',
        tool_call_id: callId,
        content: text,
      }));
  }
}

function readReply(value: unknown): ModelReply {
  const answer = readChatAnswer(value);
  if (!answer) return failAsServerError(`${LABEL} sent an answer that this app cannot read.`);
  const { finishReason, message, text, usage } = answer;
  const endState = END_STATES.get(finishReason);
  if (!endState) {
    return failAsServerError(
      INTERRUPTION_TEXTS.get(finishReason) ??
        `${LABEL} stopped for a reason that this app does not know: ${finishReason}.`,
    );
  }
  const toolCalls = endState === 'toolCalls' ? readToolCalls(message.tool_calls) : [];
  if (!toolCalls) return failAsServerError(`${LABEL} sent a tool call that this app cannot read.`);
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: message },
    endState,
    usage,
  };
}

function readChatAnswer(value: unknown): ChatAnswer | null {
  if (!isRecord(value) || !Array.isArray(value.choices)) return null;
  const choice: unknown = value.choices[0];
  const usage = readUsage(value.usage);
  if (!isRecord(choice) || !isRecord(choice.message) || !usage) return null;
  const { finish_reason: finishReason, message } = choice;
  const text = message.content ?? '';
  if (typeof finishReason !== 'string' || typeof text !== 'string') return null;
  return { finishReason, message, text, usage };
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

function readToolCalls(value: unknown): ToolCall[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const toolCalls: ToolCall[] = [];
  for (const call of value as unknown[]) {
    if (!isRecord(call) || !isRecord(call.function)) return null;
    const { id } = call;
    const { name, arguments: argumentsText } = call.function;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof argumentsText !== 'string') {
      return null;
    }
    toolCalls.push({ id, name, input: parseToolArguments(argumentsText) });
  }
  return toolCalls;
}

function failAsServerError(message: string): ModelFailure {
  return { ok: false, kind: 'serverError', message };
}
