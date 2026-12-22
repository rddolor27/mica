import type { EndState, ToolCall, Usage } from '../../shared/events.ts';
import type { Message, ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../model.ts';
import type { JsonSchema, ObjectSchema } from '../schema.ts';
import { readApiKey } from '../secrets.ts';
import { isRecord, isTokenCount, type JsonRecord } from './answerParts.ts';
import { postJson } from './http.ts';

const LABEL = 'Claude';
const KEY_NAME = 'ANTHROPIC_API_KEY';
const MISSING_KEY_TEXT = `Set ${KEY_NAME} in the .env file.`;
const MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
const THINKING_EFFORT = 'medium';
const FIVE_MINUTE_CACHE = { type: 'ephemeral' };

const END_STATES = new Map<string, EndState>([
  ['tool_use', 'toolCalls'],
  ['end_turn', 'finished'],
  ['stop_sequence', 'finished'],
  ['max_tokens', 'cutOff'],
  ['model_context_window_exceeded', 'cutOff'],
  ['refusal', 'refused'],
]);

type ClaudeAnswer = { stopReason: string; content: JsonRecord[]; usage: Usage };

export function createClaudeProvider(): ModelProvider {
  return {
    id: 'claude',
    label: LABEL,
    isFake: false,
    findSetupProblem: () => (readApiKey(KEY_NAME) ? null : MISSING_KEY_TEXT),
    async requestReply(request) {
      const apiKey = readApiKey(KEY_NAME);
      if (!apiKey) return { ok: false, kind: 'notSetUp', message: MISSING_KEY_TEXT };
      const response = await postJson({
        providerLabel: LABEL,
        url: MESSAGES_URL,
        headers: { 'x-api-key': apiKey, 'anthropic-version': API_VERSION },
        body: buildMessagesRequest(request),
        signal: request.signal,
      });
      return response.ok ? readReply(response.value) : response;
    },
  };
}

function buildMessagesRequest(request: ModelRequest) {
  const { model, instructions, messages, tools, maxOutputTokens } = request;
  const isLaterTurn = messages.length > 1;
  return {
    model: model.providerModelId,
    max_tokens: maxOutputTokens,
    thinking: { type: 'adaptive' },
    output_config: { effort: THINKING_EFFORT },
    ...(tools.length > 0 && {
      tools: tools.map(({ name, description, inputSchema }) => ({
        name,
        description,
        strict: true,
        input_schema: toStrictSchema(inputSchema),
      })),
    }),
    system: [{ type: 'text', text: instructions, cache_control: FIVE_MINUTE_CACHE }],
    messages: messages.map(toClaudeMessage),
    ...(isLaterTurn && { cache_control: FIVE_MINUTE_CACHE }),
  };
}

function toClaudeMessage(message: Message) {
  switch (message.role) {
    case 'user':
      return { role: 'user', content: message.text };
    case 'assistant':
      return { role: 'assistant', content: message.raw };
    case 'toolResults':
      return {
        role: 'user',
        content: message.results.map(({ callId, succeeded, text }) => ({
          type: 'tool_result',
          tool_use_id: callId,
          content: text,
          is_error: !succeeded,
        })),
      };
  }
}

function toStrictSchema(schema: JsonSchema): JsonSchema {
  if (schema.type === 'object') return { ...schema, properties: putRequiredFirst(schema) };
  if (schema.type === 'array') return describeListLength(schema);
  return schema;
}

function putRequiredFirst({ properties, required }: ObjectSchema): Record<string, JsonSchema> {
  const entries = Object.entries(properties).map(
    ([name, property]) => [name, toStrictSchema(property)] as const,
  );
  return Object.fromEntries([
    ...entries.filter(([name]) => required.includes(name)),
    ...entries.filter(([name]) => !required.includes(name)),
  ]);
}

function describeListLength({
  items,
  minItems = 0,
  maxItems,
  description,
}: Extract<JsonSchema, { type: 'array' }>): JsonSchema {
  const parts = [
    description,
    minItems > 1 && `At least ${minItems} items.`,
    maxItems !== undefined && `At most ${maxItems} items.`,
  ];
  return {
    type: 'array',
    description: parts.filter(Boolean).join(' '),
    items: toStrictSchema(items),
    minItems: Math.min(minItems, 1),
  };
}

function readReply(value: unknown): ModelReply {
  const answer = readAnswer(value);
  if (!answer) return failAsServerError(`${LABEL} sent an answer that this app cannot read.`);
  const { stopReason, content, usage } = answer;
  const endState = END_STATES.get(stopReason);
  if (!endState) return failAsServerError(describeUnusableStop(stopReason));
  const toolCalls = endState === 'toolCalls' ? readToolCalls(content) : [];
  if (!toolCalls) return failAsServerError(`${LABEL} sent a tool call that this app cannot read.`);
  return {
    ok: true,
    message: { role: 'assistant', text: joinText(content), toolCalls, raw: content },
    endState,
    usage,
  };
}

function describeUnusableStop(stopReason: string): string {
  return stopReason === 'schema_enforcement_failed'
    ? `${LABEL} could not put its answer in the form this step needs. Try again.`
    : `${LABEL} stopped for a reason that this app does not know: ${stopReason}.`;
}

function readAnswer(value: unknown): ClaudeAnswer | null {
  if (!isRecord(value)) return null;
  const { stop_reason: stopReason, content } = value;
  const usage = readUsage(value.usage);
  if (typeof stopReason !== 'string' || !Array.isArray(content) || !usage) return null;
  return content.every(isRecord) ? { stopReason, content, usage } : null;
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const inputTokens = usage.input_tokens;
  const cachedInputTokens = usage.cache_read_input_tokens ?? 0;
  const cacheWriteTokens = usage.cache_creation_input_tokens ?? 0;
  const outputTokens = usage.output_tokens;
  return isTokenCount(inputTokens) &&
    isTokenCount(cachedInputTokens) &&
    isTokenCount(cacheWriteTokens) &&
    isTokenCount(outputTokens)
    ? { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens }
    : null;
}

function readToolCalls(content: JsonRecord[]): ToolCall[] | null {
  const toolCalls: ToolCall[] = [];
  for (const { type, id, name, input } of content) {
    if (type !== 'tool_use') continue;
    if (typeof id !== 'string' || typeof name !== 'string' || !isRecord(input)) return null;
    toolCalls.push({ id, name, input });
  }
  return toolCalls.length > 0 ? toolCalls : null;
}

function joinText(content: JsonRecord[]): string {
  return content
    .flatMap(({ type, text }) => (type === 'text' && typeof text === 'string' ? [text] : []))
    .join('\n');
}

function failAsServerError(message: string): ModelFailure {
  return { ok: false, kind: 'serverError', message };
}
