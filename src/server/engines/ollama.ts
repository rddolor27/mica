import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { EndState, ToolCall, Usage } from '../../shared/events.ts';
import type { ModelEntry } from '../../shared/models.ts';
import type { Message, ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../model.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  type JsonRecord,
} from '../providers/answerParts.ts';
import { failAsServerError } from '../providers/chatFormat.ts';
import type { EngineDetector } from './detection/engineDetector.ts';
import type { Engine, EngineConnection, ModelListReading } from './engine.ts';
import { describeLostConnection, failAsTooLong, isContextFull } from './shared/localFailures.ts';
import { postLocally, readBody, type LocalResponse } from './shared/localHttp.ts';

const LABEL = 'Ollama';
const RETRY_DELAY_MS = 2000;

type ChatAnswer = {
  doneReason: string;
  message: JsonRecord;
  text: string;
  toolCalls: ToolCall[];
  usage: Usage;
};

export const ollama: EngineConnection = {
  modelListPath: '/api/tags',
  readModelList: readDownloadedModels,
  createProvider: createOllamaProvider,
};

function readDownloadedModels(response: LocalResponse): ModelListReading {
  const models = readBody(response)?.models;
  if (!isRecordList(models)) return null;
  return models.flatMap(({ name }) =>
    typeof name === 'string' ? [{ name, contextTokens: null }] : [],
  );
}

function createOllamaProvider(engine: Engine, detector: EngineDetector): ModelProvider {
  return {
    id: engine.id,
    label: LABEL,
    isFake: false,
    findSetupProblem: () => detector.findSetupProblem(engine.id),
    async requestReply(request) {
      const firstReply = await requestOnce(engine, request);
      if (firstReply.ok || firstReply.kind !== 'serverError') return firstReply;
      await wait(RETRY_DELAY_MS, undefined, { signal: request.signal });
      return requestOnce(engine, request);
    },
  };
}

async function requestOnce(engine: Engine, request: ModelRequest): Promise<ModelReply> {
  const url = `${engine.address}/api/chat`;
  let response: LocalResponse;
  try {
    response = await postLocally(url, buildChatRequest(request), request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return describeLostConnection(engine, error);
  }
  return response.status === 200
    ? readReply(response.value, request.model)
    : readFailure(response, request.model);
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
  if (endState === 'cutOff' && isContextFull(usage, model.contextTokens)) {
    return failAsTooLong(model.label, model.contextTokens);
  }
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

function readFailure({ status, value }: LocalResponse, model: ModelEntry): ModelFailure {
  if (status === 404) {
    return {
      ok: false,
      kind: 'notSetUp',
      message: `${model.label} is not downloaded yet. Open a terminal and run: ollama pull ${model.providerModelId}`,
    };
  }
  const detail =
    isRecord(value) && typeof value.error === 'string' ? cleanErrorDetail(value.error) : '';
  if (/context (length|size)/i.test(detail)) {
    return failAsTooLong(model.label, model.contextTokens);
  }
  if (status >= 500) {
    return failAsServerError(`${LABEL} could not finish the answer (code ${status}). ${detail}`);
  }
  return {
    ok: false,
    kind: 'badRequest',
    message: `${LABEL} did not accept the request (code ${status}). ${detail}`,
  };
}
