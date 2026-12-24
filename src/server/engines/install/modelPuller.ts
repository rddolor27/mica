import type { ModelFailure } from '../../model.ts';
import type { Engine, ModelOffer, ModelStore } from '../engine.ts';
import { DownloadJobs } from './downloadJobs.ts';
import type { InstallProgress } from './engineInstaller.ts';

const REMOVE_LIMIT_MS = 60_000;

export type UseAwake = <T>(
  engine: Engine,
  signal: AbortSignal,
  work: () => Promise<T>,
) => Promise<T | ModelFailure>;

export type ModelProgress = Pick<
  InstallProgress,
  'isWorking' | 'isComplete' | 'step' | 'problem' | 'doneBytes'
>;

export class ModelPuller {
  readonly #jobs = new DownloadJobs();
  readonly #doneBytes = new Map<string, number>();

  readProgress(engine: Engine, offer: ModelOffer, isComplete: boolean): ModelProgress {
    const target = findTarget(engine, offer);
    const job = this.#jobs.find(target);
    return {
      isWorking: job !== undefined,
      isComplete,
      step: job?.step ?? '',
      problem: this.#jobs.readProblem(target),
      doneBytes: this.#doneBytes.get(target) ?? 0,
    };
  }

  pull(engine: Engine, store: ModelStore, offer: ModelOffer, useAwake: UseAwake): void {
    const target = findTarget(engine, offer);
    this.#jobs.start(target, async (job) => {
      const { signal } = job.stopper;
      const outcome = await useAwake(engine, signal, () => {
        job.step = `Downloading ${offer.label}`;
        const showDoneBytes = (doneBytes: number) => this.#doneBytes.set(target, doneBytes);
        return store.download(engine, offer, showDoneBytes, signal);
      });
      const problem = readProblem(outcome);
      if (problem === null) this.#doneBytes.delete(target);
      return problem;
    });
  }

  pause(engine: Engine, offer: ModelOffer): Promise<void> {
    return this.#jobs.pause(findTarget(engine, offer));
  }

  async remove(
    engine: Engine,
    store: ModelStore,
    { name }: ModelOffer,
    useAwake: UseAwake,
  ): Promise<string | null> {
    const signal = AbortSignal.timeout(REMOVE_LIMIT_MS);
    return readProblem(
      await useAwake(engine, signal, () => store.remove(engine, name, signal)),
    );
  }
}

function findTarget({ id }: Engine, { name }: ModelOffer): string {
  return `${id}/${name}`;
}

function readProblem(outcome: string | null | ModelFailure): string | null {
  return typeof outcome === 'object' && outcome !== null ? outcome.message : outcome;
}
