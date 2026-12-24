import { setTimeout as wait } from 'node:timers/promises';
import type { ModelFailure } from '../../model.ts';
import { askForModels, REQUEST_TIME_LIMIT_MS } from '../detection/askForModels.ts';
import type { EngineDetector } from '../detection/engineDetector.ts';
import type { Engine, EngineConnection } from '../engine.ts';
import { llamaCpp } from '../llama-cpp/llamaCpp.ts';

const AUTOMATIC_MODEL = 'automatic';
const WAKE_CHECK_DELAY_MS = 300;

export const mica: EngineConnection = {
  ...llamaCpp,
  readModelList(response, address) {
    const reading = llamaCpp.readModelList(response, address);
    return Array.isArray(reading)
      ? reading.map((model) => ({ ...model, name: AUTOMATIC_MODEL, loadedName: model.name }))
      : reading;
  },
  createProvider(engine, detector, limits) {
    const provider = llamaCpp.createProvider(engine, detector, limits);
    const sleepDelayMs = (engine.sleepsAfterMinutes ?? 0) * 60_000;
    let openRequestCount = 0;
    let sleepTimer: NodeJS.Timeout | undefined;
    return {
      ...provider,
      async requestReply(request) {
        openRequestCount += 1;
        clearTimeout(sleepTimer);
        try {
          const failure = await wakeUp(engine, detector, request.signal);
          return failure ?? (await provider.requestReply(request));
        } finally {
          openRequestCount -= 1;
          if (openRequestCount === 0) {
            sleepTimer = setTimeout(() => detector.run(engine.id, 'stop'), sleepDelayMs).unref();
          }
        }
      },
    };
  },
};

async function wakeUp(
  engine: Engine,
  detector: EngineDetector,
  signal: AbortSignal,
): Promise<ModelFailure | null> {
  let wasStarted = false;
  while (true) {
    const answer = await askForModels(engine, REQUEST_TIME_LIMIT_MS, signal);
    if (answer.state !== 'silent' && answer.state !== 'starting') return null;
    const installation = await detector.readInstallation(engine);
    if (installation?.state === 'installed') {
      if (wasStarted) return failToWake(engine, installation.problem);
      await detector.run(engine.id, 'start');
      wasStarted = true;
    } else if (installation?.state !== 'started') {
      return failToWake(engine, `It is not installed. ${engine.howToStart}`);
    }
    await wait(WAKE_CHECK_DELAY_MS, undefined, { signal });
  }
}

function failToWake({ label }: Engine, reason: string): ModelFailure {
  return { ok: false, kind: 'notSetUp', message: `${label} could not start. ${reason}` };
}
