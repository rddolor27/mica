import type { HarnessInfo, HarnessState } from '../../shared/harnesses.ts';
import type { Harness, SignIn } from './harness.ts';
import { findProgram, type Program } from './shared/findProgram.ts';
import { runProgram } from './shared/runProgram.ts';

const CHECK_TIME_LIMIT_MS = 8000;

type Reading = { state: HarnessState; stateText: string; program: Program | null };

export class HarnessDetector {
  readonly #harnesses: Harness[];
  readonly #readings = new Map<string, Reading>();
  readonly #openChecks = new Map<string, Promise<Reading>>();

  constructor(harnesses: Harness[]) {
    this.#harnesses = harnesses;
  }

  async detect(): Promise<HarnessInfo[]> {
    return Promise.all(
      this.#harnesses.map(async (harness) => {
        const { id, label, strength, websiteUrl } = harness;
        const { state, stateText } = await this.#findReading(harness);
        return { id, label, strength, websiteUrl, state, stateText };
      }),
    );
  }

  findSetupProblem(harnessId: string): string | null {
    const reading = this.#readings.get(harnessId);
    return reading?.state === 'ready' ? null : (reading?.stateText ?? 'Not checked yet.');
  }

  async findReadyProgram(harness: Harness): Promise<Program | null> {
    const reading = await this.#findReading(harness);
    return reading.state === 'ready' ? reading.program : null;
  }

  forgetReading(harnessId: string): void {
    this.#readings.delete(harnessId);
  }

  async #findReading(harness: Harness): Promise<Reading> {
    const lastReading = this.#readings.get(harness.id);
    if (lastReading?.state === 'ready') return lastReading;
    const openCheck = this.#openChecks.get(harness.id);
    if (openCheck) return openCheck;
    const check = this.#check(harness).finally(() => this.#openChecks.delete(harness.id));
    this.#openChecks.set(harness.id, check);
    return check;
  }

  async #check(harness: Harness): Promise<Reading> {
    const program = findProgram(harness.command);
    const reading = program
      ? { ...describeSignIn(harness, await readSignIn(harness, program)), program }
      : describeMissingProgram(harness);
    this.#readings.set(harness.id, reading);
    return reading;
  }
}

async function readSignIn(harness: Harness, program: Program): Promise<SignIn> {
  try {
    const result = await runProgram(program, {
      arguments: harness.signInCheck,
      input: '',
      signal: AbortSignal.timeout(CHECK_TIME_LIMIT_MS),
    });
    return harness.readSignIn(result);
  } catch {
    return 'unknown';
  }
}

function describeSignIn(
  { howToSignIn }: Harness,
  signIn: SignIn,
): Pick<Reading, 'state' | 'stateText'> {
  switch (signIn) {
    case 'withPlan':
      return { state: 'ready', stateText: 'You are signed in with your plan. It needs no API key.' };
    case 'nobody':
      return {
        state: 'notSignedIn',
        stateText: `It is on this computer, but nobody is signed in. ${howToSignIn}`,
      };
    case 'paidPerUse':
      return {
        state: 'paidPerUse',
        stateText: `It is signed in with an account that pays for each use, and Mica can't count that money. Use your plan instead. ${howToSignIn}`,
      };
    case 'unknown':
      return {
        state: 'signInUnknown',
        stateText:
          'It is on this computer, but it did not say if you are signed in. Update it to the newest version, then open Settings again.',
      };
  }
}

function describeMissingProgram({ howToInstall, howToSignIn }: Harness): Reading {
  return {
    state: 'notInstalled',
    stateText: `It is not on this computer. ${howToInstall} ${howToSignIn}`,
    program: null,
  };
}
