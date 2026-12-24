export type DownloadJob = {
  stopper: AbortController;
  step: string;
  canPause: boolean;
  ending: Promise<void>;
};

export class DownloadJobs {
  readonly #jobs = new Map<string, DownloadJob>();
  readonly #problems = new Map<string, string>();

  find(target: string): DownloadJob | undefined {
    return this.#jobs.get(target);
  }

  readProblem(target: string): string {
    return this.#problems.get(target) ?? '';
  }

  setProblem(target: string, problem: string): void {
    this.#problems.set(target, problem);
  }

  forgetProblem(target: string): void {
    this.#problems.delete(target);
  }

  start(target: string, work: (job: DownloadJob) => Promise<string | null>): void {
    this.forgetProblem(target);
    const job: DownloadJob = {
      stopper: new AbortController(),
      step: 'Starting',
      canPause: true,
      ending: Promise.resolve(),
    };
    this.#jobs.set(target, job);
    job.ending = work(job)
      .catch((error: unknown) => {
        if (job.stopper.signal.aborted) return null;
        console.error(error);
        return `It could not finish: ${error instanceof Error ? error.message : String(error)}`;
      })
      .then((problem) => {
        this.#jobs.delete(target);
        if (problem !== null) this.setProblem(target, problem);
      });
  }

  async pause(target: string): Promise<void> {
    const job = this.find(target);
    job?.stopper.abort();
    await job?.ending;
  }
}
