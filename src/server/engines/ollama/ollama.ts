import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { EndState, ToolCall, Usage } from '../../../shared/events.ts';
import type { ModelEntry } from '../../../shared/models.ts';
import { followAnswer } from '../../liveLines.ts';
import type { Message, ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../../model.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  type JsonRecord,
  parseJson,
} from '../../providers/shared/answerParts.ts';
import { failAsServerError } from '../../providers/shared/chatFormat.ts';
import { askForModels, REQUEST_TIME_LIMIT_MS } from '../detection/askForModels.ts';
import type { EngineDetector } from '../detection/engineDetector.ts';
import type {
  Engine,
  EngineConnection,
  EngineLimits,
  ModelListReading,
  ServedModel,
} from '../engine.ts';
import {
  describeLostConnection,
  failAsNotDownloaded,
  failAsNotRunning,
  failAsTooLong,
  isContextFull,
} from '../shared/localFailures.ts';
import { postLocally, readBody, type LocalResponse } from '../shared/localHttp.ts';
import { findUnusableReason, readTokenLimit, shortenModelName } from '../shared/servedModels.ts';
import { ollamaModelStore } from './ollamaModelStore.ts';

const LABEL = 'Ollama';
const RETRY_DELAY_MS = 2000;
const BROKEN_OFF_STATUS = 500;
const CLOUD_NAME = /:([^:/]*-)?cloud$/i;
const NEEDED_CAPABILITIES = ['completion', 'tools'];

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
  modelStore: ollamaModelStore,
};

function readDownloadedModels(response: LocalResponse): ModelListReading {
  const models = readBody(response)?.models;
  return isRecordList(models) ? models.flatMap(readDownloadedModel) : null;
}

function readDownloadedModel(row: JsonRecord): ServedModel[] {
  const { name, details } = row;
  if (typeof name !== 'string') return [];
  return [
    {
      name,
      contextTokens: readTokenLimit(isRecord(details) && details.context_length),
      unusableReason: describeMissingAbility(name, row),
    },
  ];
}

function describeMissingAbility(
  name: string,
  { remote_host: remoteHost, remote_model: remoteModel, capabilities }: JsonRecord,
): string | undefined {
  const shortName = shortenModelName(name);
  if (remoteHost || remoteModel || CLOUD_NAME.test(name)) {
    return `${shortName} runs in the cloud, not on this computer, so the app does not use it.`;
  }
  if (!Array.isArray(capabilities)) {
    return `${LABEL} does not say what ${shortName} can do. Update ${LABEL}, or download the model again.`;
  }
  return NEEDED_CAPABILITIES.every((capability) => capabilities.includes(capability))
    ? undefined
    : `${shortName} can't answer with tools, and the team needs them.`;
}

function createOllamaProvider(
  engine: Engine,
  detector: EngineDetector,
  { minContextTokens }: EngineLimits,
): ModelProvider {
  return {
    id: engine.id,
    label: LABEL,
    isFake: false,
    findSetupProblem: () => detector.findSetupProblem(engine.id),
    async requestReply(request) {
      const answer = await askForModels(engine, REQUEST_TIME_LIMIT_MS, request.signal);
      if (answer.state !== 'running') return failAsNotRunning(engine);
      const downloadedModel = answer.models.find(
        ({ name }) => name === request.model.providerModelId,
      );
      if (!downloadedModel) return failAsNotDownloaded(engine, request.model.providerModelId);
      const unusableReason = findUnusableReason(downloadedModel, minContextTokens);
      if (unusableReason) return { ok: false, kind: 'notSetUp', message: unusableReason };

      const contextTokens = request.model.contextTokens ?? minContextTokens;
      const sizedRequest = { ...request, model: { ...request.model, contextTokens } };
      const firstReply = await requestOnce(engine, sizedRequest);
      if (firstReply.ok || firstReply.kind !== 'serverError') return firstReply;
      await wait(RETRY_DELAY_MS, undefined, { signal: request.signal });
      return requestOnce(engine, sizedRequest);
    },
  };
}

async function requestOnce(engine: Engine, request: ModelRequest): Promise<ModelReply> {
  const url = `${engine.address}/api/chat`;
  let response: LocalResponse;
  try {
    response = await postLocally(
      url,
      buildChatRequest(request),
      request.signal,
      followAnswer(request, readAnswerPiece),
    );
  } catch (error) {
    if (request.signal.aborted) throw error;
    return describeLostConnection(engine, error);
  }
  const { status } = response;
  const value = joinAnswerLines(response.value);
  if (status !== 200) return readFailure(engine, { status, value }, request.model);
  return isRecord(value) && value.error !== undefined
    ? readFailure(engine, { status: BROKEN_OFF_STATUS, value }, request.model)
    : readReply(value, request.model);
}

function buildChatRequest({
  model,
  instructions,
  messages,
  tools,
  maxOutputTokens,
  showAnswerSoFar,
}: ModelRequest) {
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
    stream: showAnswerSoFar !== undefined,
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

function readAnswerPiece(line: string): string {
  const piece = parseJson(line);
  const message = isRecord(piece) ? piece.message : null;
  return isRecord(message) && typeof message.content === 'string' ? message.content : '';
}

function joinAnswerLines(value: unknown): unknown {
  if (!isRecordList(value)) return value;
  const messages = value.map(({ message }) => message).filter(isRecord);
  const content = messages.map((message) => String(message.content ?? '')).join('');
  return { ...value.at(-1), message: { ...messages.at(-1), content } };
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

function readFailure(
  engine: Engine,
  { status, value }: LocalResponse,
  model: ModelEntry,
): ModelFailure {
  if (status === 404) return failAsNotDownloaded(engine, model.providerModelId);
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
