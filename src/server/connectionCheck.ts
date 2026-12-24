import type { ModelEntry } from '../shared/models.ts';
import type { ConnectionCheck } from '../shared/settings.ts';
import { calculateCostUsd } from './cost.ts';
import type { ChosenModel } from './modelChooser.ts';

const CLOUD_TIME_LIMIT_MS = 15_000;
const HARNESS_TIME_LIMIT_MS = 60_000;
const LOCAL_TIME_LIMIT_MS = 180_000;
const MAX_OUTPUT_TOKENS = 16;

export async function checkConnection({ model, provider }: ChosenModel): Promise<ConnectionCheck> {
  const timeLimitMs = findTimeLimitMs(model);
  const signal = AbortSignal.timeout(timeLimitMs);
  const startedAt = new Date();
  try {
    const reply = await provider.requestReply({
      model,
      instructions: 'Answer with one word.',
      messages: [{ role: 'user', text: 'Say OK.' }],
      tools: [],
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      signal,
    });
    if (!reply.ok) return { works: false, message: reply.message };
    return {
      works: true,
      modelLabel: model.label,
      durationMs: Date.now() - startedAt.getTime(),
      costUsd: calculateCostUsd(model, reply.usage, startedAt),
      usesPlan: model.usesPlan,
    };
  } catch (error) {
    if (!signal.aborted) throw error;
    const seconds = timeLimitMs / 1000;
    return {
      works: false,
      message: `${provider.label} gave no usable answer within ${seconds} seconds. Try again in a few minutes.`,
    };
  }
}

function findTimeLimitMs({ runsLocally, usesPlan }: ModelEntry): number {
  if (usesPlan) return HARNESS_TIME_LIMIT_MS;
  return runsLocally ? LOCAL_TIME_LIMIT_MS : CLOUD_TIME_LIMIT_MS;
}
