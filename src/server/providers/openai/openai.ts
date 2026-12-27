import type { EndState, ToolCall, Usage } from '../../../shared/events.ts';
import type {
  Message,
  ModelErrorKind,
  ModelFailure,
  ModelProvider,
  ModelReply,
  ModelRequest,
  ToolDescription,
  WebSearchReply,
  WebSearchRequest,
} from '../../model.ts';
import type { JsonSchema } from '../../schema.ts';
import { readApiKey } from '../../secrets.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  parseToolArguments,
  type JsonRecord,
} from '../shared/answerParts.ts';
import { joinCitedText, type CitedText } from '../shared/citedText.ts';
import { postJson } from '../shared/http.ts';

const LABEL = 'OpenAI';
const KEY_NAME = 'OPENAI_API_KEY';
const MISSING_KEY_TEXT = `Set ${KEY_NAME} in the .env file.`;
const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const REASONING_EFFORT = 'low';
const UNREADABLE_ANSWER_TEXT = 'sent an answer that this app cannot read.';

const NO_BALANCE_CODES = new Set<unknown>([
  'insufficient_quota',
  'billing_not_active',
  'credit_balance_exhausted',
  'api_key_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'organization_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
]);

const INCOMPLETE_END_STATES = new Map<unknown, EndState>([
  ['max_output_tokens', 'cutOff'],
  ['content_filter', 'refused'],
]);

type Output = { text: string; isRefused: boolean; functionCalls: JsonRecord[] };

export function createOpenAiProvider(): ModelProvider {
  return {
    id: 'openai',
    label: LABEL,
    isFake: false,
    keyName: KEY_NAME,
    findSetupProblem: () => (readApiKey(KEY_NAME) ? null : MISSING_KEY_TEXT),
    async requestReply(request) {
      const response = await postResponses(buildResponsesRequest(request), request.signal);
      return response.ok ? readReply(response.value) : response;
    },
    async searchWeb(request) {
      const response = await postResponses(buildSearchRequest(request), request.signal);
      return response.ok ? readSearchReply(response.value) : response;
    },
  };
}

async function postResponses(
  body: unknown,
  signal: AbortSignal,
): Promise<{ ok: true; value: unknown } | ModelFailure> {
  const apiKey = readApiKey(KEY_NAME);
  if (!apiKey) return { ok: false, kind: 'notSetUp', message: MISSING_KEY_TEXT };
  return postJson({
    providerLabel: LABEL,
    url: RESPONSES_URL,
    headers: { Authorization: `Bearer ${apiKey}` },
    body,
    signal,
    findSpecialErrorKind,
  });
}

function buildResponsesRequest(request: ModelRequest) {
  return {
    model: request.model.providerModelId,
    input: [
      { role: 'developer', content: request.instructions },
      ...request.messages.flatMap(toInputItems),
    ],
    tools: request.tools.map(toFunctionTool),
    reasoning: { effort: REASONING_EFFORT },
    max_output_tokens: request.maxOutputTokens,
    store: false,
  };
}

function buildSearchRequest(request: WebSearchRequest) {
  return {
    model: request.model.providerModelId,
    input: [
      { role: 'developer', content: request.instructions },
      { role: 'user', content: request.question },
    ],
    tools: [{ type: 'web_search', search_context_size: 'low' }],
    tool_choice: 'required',
    max_tool_calls: request.maxSearches,
    reasoning: { effort: REASONING_EFFORT },
    max_output_tokens: request.maxOutputTokens,
    store: false,
  };
}

function toInputItems(message: Message): unknown {
  switch (message.role) {
    case 'user':
      return { role: 'user', content: message.text };
    case 'assistant':
      return message.raw;
    case 'toolResults':
      return message.results.map(({ callId, text }) => ({
        type: 'function_call_output',
        call_id: callId,
        output: text,
      }));
  }
}

function toFunctionTool({ name, description, inputSchema }: ToolDescription) {
  return {
    type: 'function',
    name,
    description,
    parameters: inputSchema,
    strict: requiresEveryField(inputSchema),
  };
}

function requiresEveryField(schema: JsonSchema): boolean {
  if (schema.type === 'array') return requiresEveryField(schema.items);
  if (schema.type !== 'object') return true;
  return Object.entries(schema.properties).every(
    ([name, property]) => schema.required.includes(name) && requiresEveryField(property),
  );
}

function findSpecialErrorKind(status: number, body: unknown): ModelErrorKind | null {
  const error = isRecord(body) && isRecord(body.error) ? body.error : {};
  if (NO_BALANCE_CODES.has(error.code) || NO_BALANCE_CODES.has(error.type)) return 'noBalance';
  return status === 403 ? 'badRequest' : null;
}

function readReply(answer: unknown): ModelReply {
  if (!isRecord(answer)) return failServer(UNREADABLE_ANSWER_TEXT);
  if (answer.status === 'failed') return failServer(describeFailedAnswer(answer.error));

  const output = readOutput(answer.output);
  if (!output) return failServer(UNREADABLE_ANSWER_TEXT);
  const endState = findEndState(answer, output);
  if (!endState) {
    return failServer(`stopped for a reason that this app does not know: ${describeStop(answer)}.`);
  }
  const usage = readUsage(answer.usage);
  if (!usage) return failServer('sent an answer without token counts that this app can read.');
  const toolCalls = endState === 'toolCalls' ? readToolCalls(output.functionCalls) : [];
  if (!toolCalls) return failServer('sent a tool call that this app cannot read.');
  return {
    ok: true,
    message: { role: 'assistant', text: output.text, toolCalls, raw: answer.output },
    endState,
    usage,
  };
}

function readSearchReply(answer: unknown): WebSearchReply {
  if (!isRecord(answer)) return failServer(UNREADABLE_ANSWER_TEXT);
  if (answer.status === 'failed') return failServer(describeFailedAnswer(answer.error));
  const { output: items } = answer;
  const output = readOutput(items);
  const usage = readUsage(answer.usage);
  if (!isRecordList(items) || !output || !usage) return failServer(UNREADABLE_ANSWER_TEXT);
  const searchCalls = items.filter(isSearchCall);
  const lastCallIndex = items.findLastIndex(({ type }) => type === 'web_search_call');
  const parts = items
    .slice(lastCallIndex + 1)
    .flatMap(({ content }) => (isRecordList(content) ? content : []))
    .flatMap(readCitedText);
  const { text, sources } = joinCitedText(parts);
  return {
    ok: true,
    text,
    sources,
    problem: findSearchProblem(answer, output, searchCalls, sources.length > 0),
    searchCount: searchCalls.length,
    usage,
  };
}

function isSearchCall({ type, action }: JsonRecord): boolean {
  const actionType = isRecord(action) ? action.type : null;
  return type === 'web_search_call' && actionType !== 'open_page' && actionType !== 'find_in_page';
}

function readCitedText({ text, annotations }: JsonRecord): CitedText[] {
  if (!isText(text)) return [];
  const parts: CitedText[] = [];
  let position = 0;
  for (const citation of isRecordList(annotations) ? annotations : []) {
    const { url, title, start_index: start, end_index: end } = citation;
    if (!isText(url) || !isTokenCount(start) || !isTokenCount(end) || start < position) continue;
    const citedText = text.slice(start, end);
    const isLinkText = /https?:|^\s*[[(]/.test(citedText);
    parts.push({
      text: text.slice(position, isLinkText ? start : end),
      sources: [{ url, title: isText(title) ? title : url }],
    });
    position = end;
  }
  return [...parts, { text: text.slice(position), sources: [] }];
}

function findSearchProblem(
  answer: JsonRecord,
  output: Output,
  searchCalls: JsonRecord[],
  hasSources: boolean,
): string | null {
  const endState = findEndState(answer, output);
  if (endState === 'cutOff') return 'The answer was too long and was cut off.';
  if (endState === 'refused') return `${LABEL} refused to answer this question.`;
  if (endState !== 'finished') return `${LABEL} stopped early: ${describeStop(answer)}.`;
  const hasFailed = searchCalls.some(({ status }) => status === 'failed');
  return hasFailed && !hasSources ? `${LABEL} could not search the web.` : null;
}

function readOutput(items: unknown): Output | null {
  if (!isRecordList(items)) return null;
  const contents = items.filter((item) => item.type === 'message').map((item) => item.content);
  if (!contents.every(isRecordList)) return null;
  const parts = contents.flat();
  return {
    text: parts
      .map((part) => part.text ?? part.refusal)
      .filter(isText)
      .join('\n\n'),
    isRefused: parts.some((part) => part.type === 'refusal'),
    functionCalls: items.filter((item) => item.type === 'function_call'),
  };
}

function findEndState(answer: JsonRecord, output: Output): EndState | null {
  if (answer.status === 'incomplete') {
    return INCOMPLETE_END_STATES.get(readIncompleteReason(answer)) ?? null;
  }
  if (answer.status !== 'completed') return null;
  if (output.isRefused) return 'refused';
  return output.functionCalls.length > 0 ? 'toolCalls' : 'finished';
}

function readIncompleteReason(answer: JsonRecord): unknown {
  return isRecord(answer.incomplete_details) ? answer.incomplete_details.reason : null;
}

function describeStop(answer: JsonRecord): string {
  return [answer.status, readIncompleteReason(answer)].filter(isText).join(', ') || 'no status';
}

function readToolCalls(functionCalls: JsonRecord[]): ToolCall[] | null {
  const toolCalls: ToolCall[] = [];
  for (const { call_id: id, name, arguments: argumentsText, status = 'completed' } of functionCalls) {
    if (!isText(id) || !isText(name) || !isText(argumentsText) || status !== 'completed') return null;
    toolCalls.push({ id, name, input: parseToolArguments(argumentsText) });
  }
  return toolCalls;
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage) || !isRecord(usage.input_tokens_details)) return null;
  const { input_tokens: allInputTokens, output_tokens: outputTokens } = usage;
  const { cached_tokens: cachedInputTokens, cache_write_tokens: cacheWriteTokens = 0 } =
    usage.input_tokens_details;
  if (
    !isTokenCount(allInputTokens) ||
    !isTokenCount(cachedInputTokens) ||
    !isTokenCount(cacheWriteTokens) ||
    !isTokenCount(outputTokens)
  ) {
    return null;
  }
  const inputTokens = allInputTokens - cachedInputTokens - cacheWriteTokens;
  if (!isTokenCount(inputTokens)) return null;
  return { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens };
}

function describeFailedAnswer(error: unknown): string {
  const { code, message } = isRecord(error) ? error : {};
  const reason = cleanErrorDetail([code, message].filter(isText).join(': '));
  return `could not finish its answer. ${reason}`.trim();
}

function failServer(problem: string): ModelFailure {
  return { ok: false, kind: 'serverError', message: `${LABEL} ${problem}` };
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}
