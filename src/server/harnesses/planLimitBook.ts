import type { PlanLimits, PlanWindow, PlanWindowState } from '../../shared/planLimits.ts';
import type { ProgramResult } from '../programs.ts';
import type { Harness, PlanLimitSource } from './harness.ts';
import type { HarnessDetector } from './harnessDetector.ts';
import type { Program } from './shared/findProgram.ts';
import { type ProgramRequest, runProgram } from './shared/runProgram.ts';

const TIME_LIMIT_MS = 8000;
const SHORTEST_GAP_MS = 60_000;

type Check = { startedAtMs: number; isConnected: Promise<boolean> };

export class PlanLimitBook {
  readonly #harnesses: Harness[];
  readonly #detector: HarnessDetector;
  readonly #windows = new Map<string, PlanWindow[]>();
  readonly #checks = new Map<string, Check>();

  constructor(harnesses: Harness[], detector: HarnessDetector) {
    this.#harnesses = harnesses;
    this.#detector = detector;
  }

  async readLimits(): Promise<PlanLimits[]> {
    const limits = await Promise.all(this.#harnesses.map((harness) => this.#readHarness(harness)));
    return limits.filter((found) => found !== null);
  }

  noteAnswer({ id, planLimits }: Harness, result: ProgramResult): void {
    if (!planLimits || planLimits.request) return;
    const newWindows = markAsReadNow(planLimits.readWindows(result));
    const olderWindows = this.#listWindows(id).filter(
      ({ lengthMinutes }) => !newWindows.some((window) => window.lengthMinutes === lengthMinutes),
    );
    this.#windows.set(id, [...olderWindows, ...newWindows]);
  }

  async #readHarness(harness: Harness): Promise<PlanLimits | null> {
    const { id, label, planLimits } = harness;
    if (!planLimits || !(await this.#checkOncePerMinute(harness, planLimits))) return null;
    return {
      harnessId: id,
      label,
      windows: this.#listWindows(id).toSorted(
        (one, other) => (one.lengthMinutes ?? Infinity) - (other.lengthMinutes ?? Infinity),
      ),
      comesWithAnswers: !planLimits.request,
    };
  }

  #checkOncePerMinute(harness: Harness, planLimits: PlanLimitSource): Promise<boolean> {
    const lastCheck = this.#checks.get(harness.id);
    if (lastCheck && Date.now() - lastCheck.startedAtMs < SHORTEST_GAP_MS) {
      return lastCheck.isConnected;
    }
    const isConnected = this.#check(harness, planLimits);
    this.#checks.set(harness.id, { startedAtMs: Date.now(), isConnected });
    return isConnected;
  }

  async #check(
    harness: Harness,
    { request, readWindows }: PlanLimitSource,
  ): Promise<boolean> {
    const program = await this.#detector.findReadyProgram(harness);
    if (!program) return false;
    if (!request) return true;
    const result = await askProgram(program, request);
    const windows = result ? readWindows(result) : [];
    if (windows.length > 0) this.#windows.set(harness.id, markAsReadNow(windows));
    return true;
  }

  #listWindows(harnessId: string): PlanWindow[] {
    return this.#windows.get(harnessId) ?? [];
  }
}

async function askProgram(
  program: Program,
  request: ProgramRequest,
): Promise<ProgramResult | null> {
  try {
    return await runProgram(program, { ...request, signal: AbortSignal.timeout(TIME_LIMIT_MS) });
  } catch {
    return null;
  }
}

function markAsReadNow(windows: PlanWindowState[]): PlanWindow[] {
  const readAt = new Date().toISOString();
  return windows.map((window) => ({ ...window, readAt }));
}
