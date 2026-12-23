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

type ChatEngineParts = Pick<EngineConnection, 'modelListPath' | 'readModelList'> & {
  tooLongSign: RegExp;
};

export function createChatEngine({ tooLongSign, ...modelList }: ChatEngineParts): EngineConnection {
  return {
    ...modelList,
    createProvider: (engine, detector, { minContextTokens }) =>
      createChatProvider(engine, minContextTokens, tooLongSign, detector),
  };
}

function createChatProvider(
  engine: Engine,
  minContextTokens: number,
  tooLongSign: RegExp,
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
      const { address, models } = answer;
      const model = models.find(({ name }) => name === request.model.providerModelId);
      if (!model) return failAsOtherModel(engine, request, models);
      if (isContextTooSmall(model, minContextTokens)) {
        const message = describeSmallContext(model, minContextTokens);
        return { ok: false, kind: 'notSetUp', message };
      }
      return requestAnswer(engine, address, model, tooLongSign, request);
    },
  };
}

async function requestAnswer(
  engine: Engine,
  address: string,
  model: ServedModel,
  tooLongSign: RegExp,
  request: ModelRequest,
): Promise<ModelReply> {
  const url = `${address}/v1/chat/completions`;
  let response: LocalResponse;
  try {
    response = await postLocally(url, buildChatRequest(request, model), request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return describeLostConnection(engine, error);
  }
  if (response.status === 400 && saysTooLong(response.value, tooLongSign)) {
    return failAsTooLong(request.model.label, model.contextTokens);
  }
  if (response.status !== 200) return readFailure(engine, response);
  const reply = readChatReply(response.value, { label: engine.label, readUsage });
  return reply.ok && reply.endState === 'cutOff' && isContextFull(reply.usage, model.contextTokens)
    ? failAsTooLong(request.model.label, model.contextTokens)
    : reply;
}

function buildChatRequest(request: ModelRequest, { name, contextTokens }: ServedModel) {
  const parts = buildChatParts(request);
  const mostInputTokens = Math.ceil(JSON.stringify(parts).length / MIN_CHARACTERS_PER_TOKEN);
  const roomForOutput = (contextTokens ?? Infinity) - mostInputTokens - SPARE_CONTEXT_TOKENS;
  return {
    model: name,
    ...parts,
    max_tokens: Math.min(request.maxOutputTokens, Math.max(roomForOutput, MIN_OUTPUT_TOKENS)),
    stream: false,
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

function readFailure({ label }: Engine, { status, value }: LocalResponse): ModelFailure {
  const detail = findErrorDetail(value);
  if (status === 401 || status === 403) {
    const message = `${label} asks for a key, and this app can't send one. Start it without a key.`;
    return { ok: false, kind: 'notSetUp', message };
  }
  if (status === 429) {
    const message = `${label} is busy with another request. Wait a moment, then try again.`;
    return { ok: false, kind: 'rateLimited', message };
  }
  if (status >= 500) {
    return failAsServerError(
      `${label} could not finish the answer (code ${status}). It may still be loading its model. ${detail}`.trim(),
    );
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
