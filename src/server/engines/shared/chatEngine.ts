import type { Usage } from '../../../shared/events.ts';
import type { ModelFailure, ModelProvider, ModelReply, ModelRequest } from '../../model.ts';
import { isRecord, isTokenCount } from '../../providers/answerParts.ts';
import { buildChatParts, failAsServerError, readChatReply } from '../../providers/chatFormat.ts';
import { findErrorDetail } from '../../providers/http.ts';
import { askForModels } from '../detection/askForModels.ts';
import type { EngineDetector } from '../detection/engineDetector.ts';
import type { Engine, EngineConnection, ServedModel } from '../engine.ts';
import {
  describeLostConnection,
  failAsAskingForKey,
  failAsNotRunning,
  failAsTooLong,
  isContextFull,
} from './localFailures.ts';
import { postLocally, type LocalResponse } from './localHttp.ts';
import { describeSmallContext, isContextTooSmall, shortenModelName } from './servedModels.ts';

const MODEL_LIST_TIME_LIMIT_MS = 30_000;
const MIN_CHARACTERS_PER_TOKEN = 3;
const SPARE_CONTEXT_TOKENS = 256;
const MIN_OUTPUT_TOKENS = 1024;
const WHOLE_ANSWER = { stream: false };
const ANSWER_IN_PIECES = { stream: true, stream_options: { include_usage: true } };

type ChatHabits = { tooLongSign: RegExp; sendsAnswerInPieces?: boolean };

type ChatEngineParts = Pick<EngineConnection, 'modelListPath' | 'readModelList'> & ChatHabits;

export function createChatEngine({
  modelListPath,
  readModelList,
  ...habits
}: ChatEngineParts): EngineConnection {
  return {
    modelListPath,
    readModelList,
    createProvider: (engine, detector, { minContextTokens }) =>
      createChatProvider(engine, habits, minContextTokens, detector),
  };
}

function createChatProvider(
  engine: Engine,
  habits: ChatHabits,
  minContextTokens: number,
  detector: EngineDetector,
): ModelProvider {
  return {
    id: engine.id,
    label: engine.label,
    isFake: false,
    findSetupProblem: () => detector.findSetupProblem(engine.id),
    async requestReply(request) {
      const answer = await askForModels(engine, MODEL_LIST_TIME_LIMIT_MS, request.signal);
      if (answer.state === 'silent') return failAsNotRunning(engine);
      if (answer.state === 'starting') return failAsStarting(engine);
      if (answer.state === 'asksForKey') return failAsAskingForKey(engine);
      const { address, models } = answer;
      const model = models.find(({ name }) => name === request.model.providerModelId);
      if (!model) return failAsOtherModel(engine, request, models);
      if (isContextTooSmall(model, minContextTokens)) {
        const message = describeSmallContext(model, minContextTokens);
        return { ok: false, kind: 'notSetUp', message };
      }
      return requestAnswer(engine, habits, address, model, request);
    },
  };
}

async function requestAnswer(
  engine: Engine,
  { tooLongSign, sendsAnswerInPieces }: ChatHabits,
  address: string,
  model: ServedModel,
  request: ModelRequest,
): Promise<ModelReply> {
  const url = `${address}/v1/chat/completions`;
  const body = {
    ...buildChatRequest(request, model),
    ...(sendsAnswerInPieces ? ANSWER_IN_PIECES : WHOLE_ANSWER),
  };
  let response: LocalResponse;
  try {
    response = await postLocally(url, body, request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return describeLostConnection(engine, error);
  }
  if (response.status !== 200 && saysTooLong(response.value, tooLongSign)) {
    return failAsTooLong(request.model.label, model.contextTokens);
  }
  if (response.status !== 200) return readFailure(engine, response);
  const reply = readChatReply(response.value, { label: engine.label, readUsage });
  const isUnfinished = reply.ok && reply.endState !== 'toolCalls';
  return isUnfinished && isContextFull(reply.usage, model.contextTokens)
    ? failAsTooLong(request.model.label, model.contextTokens)
    : reply;
}

function buildChatRequest(
  request: ModelRequest,
  { name, contextTokens, requestFields }: ServedModel,
) {
  const parts = buildChatParts(request);
  const mostInputTokens = Math.ceil(JSON.stringify(parts).length / MIN_CHARACTERS_PER_TOKEN);
  const roomForOutput = (contextTokens ?? Infinity) - mostInputTokens - SPARE_CONTEXT_TOKENS;
  return {
    model: name,
    ...parts,
    ...requestFields,
    max_tokens: Math.min(request.maxOutputTokens, Math.max(roomForOutput, MIN_OUTPUT_TOKENS)),
  };
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const { prompt_tokens: promptTokens, completion_tokens: outputTokens } = usage;
  const details = usage.prompt_tokens_details;
  const cachedInputTokens = (isRecord(details) && details.cached_tokens) || 0;
  return isTokenCount(promptTokens) && isTokenCount(outputTokens) && isTokenCount(cachedInputTokens)
    ? {
        inputTokens: promptTokens - cachedInputTokens,
        cachedInputTokens,
        cacheWriteTokens: 0,
        outputTokens,
      }
    : null;
}

function saysTooLong(value: unknown, tooLongSign: RegExp): boolean {
  const code = isRecord(value) && isRecord(value.error) ? value.error.code : '';
  return tooLongSign.test(`${code} ${findErrorDetail(value)}`);
}

function readFailure(engine: Engine, { status, value }: LocalResponse): ModelFailure {
  const { label } = engine;
  const detail = findErrorDetail(value);
  if (status === 401 || status === 403) return failAsAskingForKey(engine);
  if (status === 429) {
    const message = `${label} is busy with another request. Wait a moment, then try again.`;
    return { ok: false, kind: 'rateLimited', message };
  }
  if (status >= 500) {
    const reason = detail || 'It may still be loading its model.';
    return failAsServerError(`${label} could not finish the answer (code ${status}). ${reason}`);
  }
  const message = `${label} did not accept the request (code ${status}). ${detail}`.trim();
  return { ok: false, kind: 'badRequest', message };
}

function failAsStarting({ label }: Engine): ModelFailure {
  const message = `${label} is still loading its model. Wait a minute, then try again.`;
  return { ok: false, kind: 'notSetUp', message };
}

function failAsOtherModel(
  { label }: Engine,
  { model }: ModelRequest,
  servedModels: ServedModel[],
): ModelFailure {
  const servedNames = servedModels.map(({ name }) => shortenModelName(name)).join(', ');
  const wantedName = shortenModelName(model.providerModelId);
  return {
    ok: false,
    kind: 'notSetUp',
    message: `${label} does not have ${wantedName} loaded. It has: ${servedNames || 'no model'}. Load ${wantedName}, or choose another model in Settings.`,
  };
}
