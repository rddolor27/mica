import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { request as openRequest } from 'node:http';
import { delimiter, join } from 'node:path';
import { text as readText } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import type { EndState, ToolCall, Usage } from '../../shared/events.ts';
import type { ModelEntry } from '../../shared/models.ts';
import type { Message, ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../model.ts';
import { cleanErrorDetail, isRecord, isTokenCount, parseJson, type JsonRecord } from './answerParts.ts';

const LABEL = 'Ollama';
const CHAT_URL = 'http://127.0.0.1:11434/api/chat';
const NOT_INSTALLED_TEXT = 'Ollama is not installed. Install it from https://ollama.com/download.';
const NOT_RUNNING_TEXT =
  'Ollama is not running. Open Ollama from the Windows Start menu, then try again.';
const RETRY_DELAY_MS = 2000;
const FULL_CONTEXT_SHARE = 0.99;

type OllamaResponse = { status: number; value: unknown };

type ChatAnswer = {
  doneReason: string;
  message: JsonRecord;
  text: string;
  toolCalls: ToolCall[];
  usage: Usage;
};

export function createOllamaProvider(): ModelProvider {
  return {
    id: 'ollama',
    label: LABEL,
    isFake: false,
    findSetupProblem: () => (isInstalled() ? null : NOT_INSTALLED_TEXT),
    async requestReply(request) {
      const firstReply = await requestOnce(request);
      if (firstReply.ok || firstReply.kind !== 'serverError') return firstReply;
      await wait(RETRY_DELAY_MS, undefined, { signal: request.signal });
      return requestOnce(request);
    },
  };
}

function isInstalled(): boolean {
  const { LOCALAPPDATA = '', PATH = '' } = process.env;
  const folders = [join(LOCALAPPDATA, 'Programs', 'Ollama'), ...PATH.split(delimiter)];
  return folders.some((folder) => existsSync(join(folder, 'ollama.exe')));
}

async function requestOnce(request: ModelRequest): Promise<ModelReply> {
  let response: OllamaResponse;
  try {
    response = await postChat(buildChatRequest(request), request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return describeLostConnection(error);
  }
  return response.status === 200
    ? readReply(response.value, request.model)
    : readFailure(response, request.model);
}

function postChat(body: unknown, signal: AbortSignal): Promise<OllamaResponse> {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    const options = { method: 'POST', headers, agent: false, signal };
    const request = openRequest(CHAT_URL, options, (response) => {
      readText(response).then(
        (text) => resolve({ status: response.statusCode ?? 0, value: parseJson(text) }),
        reject,
      );
    });
    request.on('error', reject);
    request.end(JSON.stringify(body));
  });
}

function buildChatRequest({ model, instructions, messages, tools, maxOutputTokens }: ModelRequest) {
  return {
    model: model.providerModelId,
    messages: [{ role: 'system', content: instructions }, ...toChatMessages(messages)],
    ...(tools.length > 0 && {
      tools: tools.map(({ name, description, inputSchema }) => ({
        type: 'function',
        function: { name, description, parameters: inputSchema },
      })),
    }),
    options: { num_ctx: model.contextTokens, num_predict: maxOutputTokens },
    truncate: false,
    shift: false,
    think: false,
    stream: false,
  };
}

function toChatMessages(messages: Message[]): unknown[] {
  const toolNames = new Map<string, string>();
  return messages.flatMap((message): unknown[] => {
    switch (message.role) {
      case 'user':
        return [{ role: 'user', content: message.text }];
      case 'assistant':
        for (const { id, name } of message.toolCalls) toolNames.set(id, name);
        return [message.raw];
      case 'toolResults':
        return message.results.map(({ callId, text }) => ({
          role: 'tool',
          tool_name: toolNames.get(callId),
          tool_call_id: callId,
          content: text,
        }));
    }
  });
}

function readReply(value: unknown, model: ModelEntry): ModelReply {
  const answer = readChatAnswer(value);
  if (!answer) return failAsServerError(`${LABEL} sent an answer that this app cannot read.`);
  const { doneReason, message, text, toolCalls, usage } = answer;
  const endState = findEndState(doneReason, toolCalls);
  if (!endState) {
    return failAsServerError(
      `${LABEL} stopped for a reason that this app does not know: ${doneReason}.`,
    );
  }
  if (endState === 'cutOff' && isContextFull(usage, model)) return failAsTooLong(model);
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: message },
    endState,
    usage,
  };
}

function findEndState(doneReason: string, toolCalls: ToolCall[]): EndState | null {
  if (doneReason === 'length') return 'cutOff';
  if (doneReason !== 'stop') return null;
  return toolCalls.length > 0 ? 'toolCalls' : 'finished';
}

function isContextFull(usage: Usage, { contextTokens }: ModelEntry): boolean {
  const usedTokens = usage.inputTokens + usage.cachedInputTokens + usage.outputTokens;
  return usedTokens >= contextTokens * FULL_CONTEXT_SHARE;
}

function readChatAnswer(value: unknown): ChatAnswer | null {
  if (!isRecord(value) || value.done !== true || !isRecord(value.message)) return null;
  const { done_reason: doneReason, message } = value;
  const { content: text } = message;
  const toolCalls = readToolCalls(message.tool_calls ?? []);
  const usage = readUsage(value);
  if (typeof doneReason !== 'string' || typeof text !== 'string' || !toolCalls || !usage) {
    return null;
  }
  return { doneReason, message, text, toolCalls, usage };
}

function readToolCalls(value: unknown): ToolCall[] | null {
  if (!Array.isArray(value)) return null;
  const toolCalls: ToolCall[] = [];
  for (const call of value as unknown[]) {
    if (!isRecord(call) || !isRecord(call.function)) return null;
    const { name, arguments: input } = call.function;
    if (typeof name !== 'string' || !isRecord(input)) return null;
    const id = typeof call.id === 'string' && call.id ? call.id : `call_${randomUUID()}`;
    toolCalls.push({ id, name, input });
  }
  return toolCalls;
}

function readUsage(answer: JsonRecord): Usage | null {
  const promptTokens = answer.prompt_eval_count ?? 0;
  const cachedInputTokens = answer.prompt_eval_cached_count ?? 0;
  const outputTokens = answer.eval_count ?? 0;
  return isTokenCount(promptTokens) && isTokenCount(cachedInputTokens) && isTokenCount(outputTokens)
    ? {
        inputTokens: promptTokens - cachedInputTokens,
        cachedInputTokens,
        cacheWriteTokens: 0,
        outputTokens,
      }
    : null;
}

function readFailure({ status, value }: OllamaResponse, model: ModelEntry): ModelFailure {
  if (status === 404) {
    return {
      ok: false,
      kind: 'notSetUp',
      message: `${model.label} is not downloaded yet. Open a terminal and run: ollama pull ${model.providerModelId}`,
    };
  }
  const detail =
    isRecord(value) && typeof value.error === 'string' ? cleanErrorDetail(value.error) : '';
  if (/context (length|size)/i.test(detail)) return failAsTooLong(model);
  if (status >= 500) {
    return failAsServerError(`${LABEL} could not finish the answer (code ${status}). ${detail}`);
  }
  return {
    ok: false,
    kind: 'badRequest',
    message: `${LABEL} did not accept the request (code ${status}). ${detail}`,
  };
}

function describeLostConnection(error: unknown): ModelFailure {
  if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED') {
    const message = `${LABEL} closed before it finished its answer. Check that it is running, then try again.`;
    return { ok: false, kind: 'noConnection', message };
  }
  const message = isInstalled() ? NOT_RUNNING_TEXT : NOT_INSTALLED_TEXT;
  return { ok: false, kind: 'notSetUp', message };
}

function failAsTooLong({ label, contextTokens }: ModelEntry): ModelFailure {
  const limit = contextTokens.toLocaleString('en-US');
  return {
    ok: false,
    kind: 'tooLong',
    message: `This task is too long for ${label}. The task and the answer together can have at most ${limit} tokens. Choose a model that can read more for this role in Settings.`,
  };
}

function failAsServerError(message: string): ModelFailure {
  return { ok: false, kind: 'serverError', message };
}
