import type { EndState, ToolCall, Usage } from '../../../shared/events.ts';
import type { ModelEntry } from '../../../shared/models.ts';
import type {
  Message,
  ModelErrorKind,
  ModelFailure,
  ModelProvider,
  ModelReply,
  ModelRequest,
} from '../../model.ts';
import type { JsonSchema } from '../../schema.ts';
import { readApiKey } from '../../secrets.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  type JsonRecord,
} from '../shared/answerParts.ts';
import { postJson } from '../shared/http.ts';

const LABEL = 'Gemini';
const KEY_NAME = 'GEMINI_API_KEY';
const MISSING_KEY_TEXT = `Set ${KEY_NAME} in the .env file.`;
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const THINKING_LEVEL = 'low';

const END_STATES = new Map<string, EndState>([
  ['requires_action', 'toolCalls'],
  ['completed', 'finished'],
  ['incomplete', 'cutOff'],
  ['requires_continuation', 'cutOff'],
]);

const BLOCKED_CODES = new Set<unknown>([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'jailbreak',
  'content_blocked',
]);

const ERROR_KINDS = new Map<unknown, ModelErrorKind>([
  ['API_KEY_INVALID', 'wrongKey'],
  ['quota_exceeded', 'noBalance'],
  ['malformed_function_call', 'serverError'],
  ['malformed_tool_call', 'serverError'],
  ['unexpected_tool_call', 'serverError'],
  ['too_many_tool_calls', 'serverError'],
]);

const ADVICE = new Map<ModelErrorKind, string>([
  ['wrongKey', 'A new key can need a minute before it works.'],
  ['noBalance', 'The daily quota starts again at midnight Pacific time.'],
]);

export function createGeminiProvider(): ModelProvider {
  return {
    id: 'gemini',
    label: LABEL,
    isFake: false,
    keyName: KEY_NAME,
    findSetupProblem: () => (readApiKey(KEY_NAME) ? null : MISSING_KEY_TEXT),
    async requestReply(request) {
      const apiKey = readApiKey(KEY_NAME);
      if (!apiKey) return { ok: false, kind: 'notSetUp', message: MISSING_KEY_TEXT };
      let errorCodes: unknown[] = [];
      const response = await postJson({
        providerLabel: LABEL,
        url: INTERACTIONS_URL,
        headers: { 'x-goog-api-key': apiKey },
        body: buildInteractionRequest(request),
        signal: request.signal,
        findSpecialErrorKind(status, body) {
          errorCodes = readErrorCodes(body);
          const knownKind = ERROR_KINDS.get(errorCodes.find((code) => ERROR_KINDS.has(code)));
          return knownKind ?? (status === 403 ? 'badRequest' : null);
        },
      });
      if (response.ok) return readReply(response.value);
      if (errorCodes.some((code) => BLOCKED_CODES.has(code))) return refuseUnbilled(response.message);
      const advice = ADVICE.get(response.kind);
      return advice ? { ...response, message: `${response.message} ${advice}` } : response;
    },
  };
}

function buildInteractionRequest(request: ModelRequest) {
  const { model, instructions, messages, tools, maxOutputTokens } = request;
  return {
    model: model.providerModelId,
    store: false,
    system_instruction: instructions,
    input: toSteps(messages),
    ...(tools.length > 0 && {
      tools: tools.map(({ name, description, inputSchema }) => ({
        type: 'function',
        name,
        description,
        parameters: toGeminiSchema(inputSchema),
      })),
    }),
    generation_config: { max_output_tokens: maxOutputTokens, thinking_level: THINKING_LEVEL },
    ...(costsExtraToCache(model) && { cache_control: { mode: 'off' } }),
  };
}

function costsExtraToCache({ pricing }: ModelEntry): boolean {
  return pricing !== null && pricing.cacheWriteUsdPerMillion > pricing.inputUsdPerMillion;
}

function toSteps(messages: Message[]): unknown[] {
  const calls = messages.flatMap((message) =>
    message.role === 'assistant' ? message.toolCalls : [],
  );
  const toolNames = new Map(calls.map(({ id, name }) => [id, name]));
  return messages.flatMap((message): unknown => {
    switch (message.role) {
      case 'user':
        return { type: 'user_input', content: [{ type: 'text', text: message.text }] };
      case 'assistant':
        return message.raw;
      case 'toolResults':
        return message.results.map(({ callId, succeeded, text }) => ({
          type: 'function_result',
          name: toolNames.get(callId),
          call_id: callId,
          result: [{ type: 'text', text }],
          is_error: !succeeded,
        }));
    }
  });
}

function toGeminiSchema(schema: JsonSchema): object {
  switch (schema.type) {
    case 'object': {
      const properties = Object.entries(schema.properties).map(([name, property]) => [
        name,
        toGeminiSchema(property),
      ]);
      return {
        type: 'object',
        description: schema.description,
        properties: Object.fromEntries(properties),
        required: schema.required,
      };
    }
    case 'array':
      return {
        type: 'array',
        description: addLimits(schema.description, schema.minItems, schema.maxItems, 'items'),
        items: toGeminiSchema(schema.items),
      };
    case 'string':
      return {
        type: 'string',
        description: addLimits(
          schema.description,
          schema.minLength,
          schema.maxLength,
          'characters',
        ),
        enum: schema.enum,
      };
    default:
      return schema;
  }
}

function addLimits(
  description: string | undefined,
  min: number | undefined,
  max: number | undefined,
  unit: string,
): string | undefined {
  const limits = [min && `at least ${min}`, max && `at most ${max}`].filter(Boolean).join(', ');
  const sentences = [description, limits && `Number of ${unit}: ${limits}.`].filter(Boolean);
  return sentences.join(' ') || undefined;
}

function readErrorCodes(body: unknown): unknown[] {
  const answer: unknown = Array.isArray(body) ? body[0] : body;
  if (!isRecord(answer) || !isRecord(answer.error)) return [];
  const { code, details } = answer.error;
  return [code, ...(isRecordList(details) ? details.map(({ reason }) => reason) : [])];
}

function readReply(answer: unknown): ModelReply {
  if (!isRecord(answer) || typeof answer.status !== 'string') return failUnreadable('an answer');
  if (answer.status === 'failed') return readFailedAnswer(answer.errors);

  const endState = END_STATES.get(answer.status);
  if (!endState) {
    return failAsServerError(`stopped for a reason that this app does not know: ${answer.status}.`);
  }
  const { steps = [] } = answer;
  if (!isRecordList(steps)) return failUnreadable('an answer');
  const usage = readUsage(answer.usage);
  if (!usage) return failUnreadable('token counts');
  const toolCalls = endState === 'toolCalls' ? readToolCalls(steps) : [];
  if (!toolCalls) return failUnreadable('a tool call');
  return {
    ok: true,
    message: { role: 'assistant', text: joinText(steps), toolCalls, raw: steps },
    endState,
    usage,
  };
}

function readFailedAnswer(errors: unknown): ModelReply {
  const { code, message } = (isRecordList(errors) && errors[0]) || {};
  const detail = typeof message === 'string' ? cleanErrorDetail(message) : '';
  return BLOCKED_CODES.has(code)
    ? refuseUnbilled(detail)
    : failAsServerError(`could not finish its answer. ${detail}`.trim());
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const {
    total_input_tokens: allInputTokens,
    total_cached_tokens: cachedInputTokens = 0,
    total_output_tokens: answerTokens = 0,
    total_thought_tokens: thinkingTokens = 0,
  } = usage;
  if (
    !isTokenCount(allInputTokens) ||
    !isTokenCount(cachedInputTokens) ||
    !isTokenCount(answerTokens) ||
    !isTokenCount(thinkingTokens) ||
    cachedInputTokens > allInputTokens
  ) {
    return null;
  }
  return {
    inputTokens: allInputTokens - cachedInputTokens,
    cachedInputTokens,
    cacheWriteTokens: 0,
    outputTokens: answerTokens + thinkingTokens,
  };
}

function readToolCalls(steps: JsonRecord[]): ToolCall[] | null {
  const toolCalls: ToolCall[] = [];
  for (const { type, id, name, arguments: input } of steps) {
    if (type !== 'function_call') continue;
    if (typeof id !== 'string' || typeof name !== 'string' || !isRecord(input)) return null;
    toolCalls.push({ id, name, input });
  }
  return toolCalls.length > 0 ? toolCalls : null;
}

function joinText(steps: JsonRecord[]): string {
  return steps
    .filter(({ type }) => type === 'model_output')
    .flatMap(({ content }) => (isRecordList(content) ? content : []))
    .flatMap(({ type, text }) => (type === 'text' && typeof text === 'string' ? [text] : []))
    .join('\n');
}

function refuseUnbilled(reason: string): ModelReply {
  return {
    ok: true,
    message: { role: 'assistant', text: reason, toolCalls: [], raw: [] },
    endState: 'refused',
    usage: { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0 },
  };
}

function failUnreadable(part: string): ModelFailure {
  return failAsServerError(`sent ${part} that this app cannot read.`);
}

function failAsServerError(problem: string): ModelFailure {
  return { ok: false, kind: 'serverError', message: `${LABEL} ${problem}` };
}
