import { setTimeout as wait } from 'node:timers/promises';
import type { EngineInstallation } from '../../../shared/engines.ts';
import type { ModelFailure, ModelProvider } from '../../model.ts';
import {
  askForModels,
  type EngineAnswer,
  REQUEST_TIME_LIMIT_MS,
} from '../detection/askForModels.ts';
import type { EngineDetector } from '../detection/engineDetector.ts';
import type { Engine } from '../engine.ts';
import { failAsNotDownloaded } from '../shared/localFailures.ts';

const CHECK_DELAY_MS = 300;

type EngineUse = {
  openCount: number;
  answeringCount: number;
  sleepTimer?: NodeJS.Timeout;
  lastStop: Promise<unknown>;
};

type Need = {
  modelName?: string;
  signal: AbortSignal;
  showEngineStart?(engineLabel: string, isStarting: boolean): void;
};

type Situation = {
  answer: EngineAnswer;
  installation: EngineInstallation | null;
  localNames: string[];
  wasStartedForThis: boolean;
};

type Step = 'use' | 'start' | 'changeModel' | 'wait' | ModelFailure;

export class EngineWaker {
  readonly #detector: EngineDetector;
  readonly #sleepDelayMs: number;
  readonly #uses = new Map<string, EngineUse>();

  constructor(detector: EngineDetector, sleepsAfterMinutes: number) {
    this.#detector = detector;
    this.#sleepDelayMs = sleepsAfterMinutes * 60_000;
  }

  startWhenNeeded(engine: Engine, provider: ModelProvider): ModelProvider {
    if (!engine.recipe?.start) return provider;
    return {
      ...provider,
      requestReply: (request) => {
        const { model, signal, showEngineStart } = request;
        const need = { modelName: model.providerModelId, signal, showEngineStart };
        return this.useAwake(engine, need, () => provider.requestReply(request));
      },
    };
  }

  async useAwake<T>(engine: Engine, need: Need, work: () => Promise<T>): Promise<T | ModelFailure> {
    const use = this.#findUse(engine);
    use.openCount += 1;
    clearTimeout(use.sleepTimer);
    try {
      const failure = await this.#wakeUp(engine, use, need);
      if (failure) return failure;
      try {
        return await work();
      } finally {
        use.answeringCount -= 1;
      }
    } finally {
      use.openCount -= 1;
      if (use.openCount === 0) {
        use.sleepTimer = setTimeout(() => this.#stop(engine, use), this.#sleepDelayMs).unref();
      }
    }
  }

  async stopUnlessUsed(engine: Engine): Promise<boolean> {
    const use = this.#findUse(engine);
    if (use.openCount > 0) return false;
    clearTimeout(use.sleepTimer);
    this.#stop(engine, use);
    await use.lastStop;
    return true;
  }

  async #wakeUp(
    engine: Engine,
    use: EngineUse,
    { modelName, signal, showEngineStart }: Need,
  ): Promise<ModelFailure | null> {
    let stopBeforeStart: Promise<unknown> | null = null;
    let isStartShown = false;
    while (true) {
      const { lastStop } = use;
      await lastStop;
      const answer = await askForModels(engine, REQUEST_TIME_LIMIT_MS, signal);
      const { installation, localNames } = await this.#detector.readInstallation(engine);
      if (use.lastStop !== lastStop) continue;

      const wasStartedForThis = stopBeforeStart === lastStop;
      const situation = { answer, installation, localNames, wasStartedForThis };
      const step = chooseStep(engine, situation, modelName);
      if (typeof step === 'object') return step;
      if (step === 'use') {
        use.answeringCount += 1;
        if (isStartShown) showEngineStart?.(engine.label, false);
        return null;
      }
      if (!isStartShown) showEngineStart?.(engine.label, true);
      isStartShown = true;
      if (step === 'start') {
        stopBeforeStart = lastStop;
        await this.#detector.start(engine.id, modelName);
      }
      if (step === 'changeModel' && use.answeringCount === 0) this.#stop(engine, use);
      await wait(CHECK_DELAY_MS, undefined, { signal });
    }
  }

  #stop({ id }: Engine, use: EngineUse): void {
    use.lastStop = this.#detector.run(id, 'stop');
  }

  #findUse({ id }: Engine): EngineUse {
    const use = this.#uses.get(id) ?? {
      openCount: 0,
      answeringCount: 0,
      lastStop: Promise.resolve(),
    };
    this.#uses.set(id, use);
    return use;
  }
}

function chooseStep(
  engine: Engine,
  { answer, installation, localNames, wasStartedForThis }: Situation,
  modelName: string | undefined,
): Step {
  const isAsleep = installation?.state === 'installed' && answer.state === 'silent';
  const isStartedByMica = installation?.state === 'started';
  if (!isAsleep && !isStartedByMica) return 'use';
  if (answer.state === 'asksForKey') return 'use';
  if (answer.state === 'running') {
    const isServed = modelName === undefined || answer.models.some(({ name }) => name === modelName);
    if (isServed || wasStartedForThis) return 'use';
  } else if (!isAsleep) {
    return 'wait';
  }
  if (modelName !== undefined && !localNames.includes(modelName)) {
    return failAsNotDownloaded(engine, modelName);
  }
  if (!isAsleep) return 'changeModel';
  return wasStartedForThis ? failToStart(engine, installation.problem) : 'start';
}

function failToStart({ label }: Engine, problem: string): ModelFailure {
  const reason = problem || 'It was stopped.';
  return { ok: false, kind: 'notSetUp', message: `${label} could not start. ${reason}` };
}
