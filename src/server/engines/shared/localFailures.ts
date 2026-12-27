import type { Usage } from '../../../shared/events.ts';
import type { ModelFailure } from '../../model.ts';
import type { Engine } from '../engine.ts';
import { wasNothingListening } from './localHttp.ts';
import { labelModel } from './servedModels.ts';

const FULL_CONTEXT_SHARE = 0.99;

export function failAsNotRunning({ label, howToStart }: Engine): ModelFailure {
  return { ok: false, kind: 'notSetUp', message: `${label} is not running. ${howToStart}` };
}

export function failAsStarting({ label }: Engine): ModelFailure {
  const message = `${label} is still loading its model. Wait a minute, then try again.`;
  return { ok: false, kind: 'notSetUp', message };
}

export function failAsNotDownloaded(engine: Engine, modelName: string): ModelFailure {
  const { label } = engine;
  const message = `${label} does not have ${labelModel(engine, modelName)} yet. Open Settings and download it under ${label}, or choose another model.`;
  return { ok: false, kind: 'notSetUp', message };
}

export function describeKeyDemand({ label, howToTurnOffKey }: Engine): string {
  const howToFix = howToTurnOffKey ?? 'Start it without a key.';
  return `${label} asks for a key, and this app can't send one. ${howToFix}`;
}

export function failAsAskingForKey(engine: Engine): ModelFailure {
  return { ok: false, kind: 'notSetUp', message: describeKeyDemand(engine) };
}

export function describeLostConnection(engine: Engine, error: unknown): ModelFailure {
  if (wasNothingListening(error)) return failAsNotRunning(engine);
  const message = `${engine.label} closed before it finished its answer. Open Settings to see what happened, then try again.`;
  return { ok: false, kind: 'noConnection', message };
}

export function failAsTooLong(modelLabel: string, contextTokens: number | null): ModelFailure {
  const limit = contextTokens
    ? ` The task and the answer together can have at most ${contextTokens.toLocaleString('en-US')} tokens.`
    : '';
  return {
    ok: false,
    kind: 'tooLong',
    message: `This task is too long for ${modelLabel}.${limit} Choose a model that can read more for this role in Settings.`,
  };
}

export function isContextFull(usage: Usage, contextTokens: number | null): boolean {
  const usedTokens = usage.inputTokens + usage.cachedInputTokens + usage.outputTokens;
  return contextTokens !== null && usedTokens >= contextTokens * FULL_CONTEXT_SHARE;
}
