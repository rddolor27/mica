import type { HarnessEvent } from '../../shared/events.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import type { NocaKit } from './noca/nocaKit.ts';
import {
  deleteSessionFiles,
  type OpenedSession,
  openWebSession,
  type WebSession,
} from './webSession.ts';

const REST_LIMIT_MS = 15 * 60_000;

type Use = {
  goalId: string;
  isResting: boolean;
  opening: Promise<OpenedSession | Refusal>;
  session: WebSession | null;
};

export class WebBrowser {
  readonly #kit: NocaKit;
  readonly #sessionsFolder: string;
  readonly #isCleanedUp: Promise<void>;
  #use: Use | null = null;
  #restTimer: NodeJS.Timeout | undefined;

  constructor(kit: NocaKit, sessionsFolder: string) {
    this.#kit = kit;
    this.#sessionsFolder = sessionsFolder;
    this.#isCleanedUp = deleteSessionFiles(sessionsFolder);
  }

  findSession(goalId: string): WebSession | null {
    const use = this.#use;
    if (use?.goalId !== goalId || !use.session?.isOpen) return null;
    this.#keepAwake(use);
    return use.session;
  }

  findStartProblem(): string | null {
    return this.#kit.describeStart() ? null : describeMissingKit(this.#kit);
  }

  async openSession(goalId: string, signal: AbortSignal): Promise<OpenedSession | Refusal> {
    await this.#isCleanedUp;
    const use = this.#use;
    if (use && use.goalId !== goalId && !use.isResting) {
      return refuse('Another agent uses the browser now, and only one can use it at a time.');
    }
    if (use?.goalId === goalId && (use.session === null || use.session.isOpen)) {
      this.#keepAwake(use);
      return use.opening;
    }
    const program = this.#kit.describeStart();
    if (!program) return refuse(describeMissingKit(this.#kit));
    const closing = this.#end(use);
    const newUse: Use = {
      goalId,
      isResting: false,
      session: null,
      opening: closing.then(() => openWebSession(program, this.#sessionsFolder, signal)),
    };
    this.#use = newUse;
    try {
      const opened = await newUse.opening;
      if (opened.ok) newUse.session = opened.session;
      else if (this.#use === newUse) this.#use = null;
      return opened;
    } catch (error) {
      if (this.#use === newUse) this.#use = null;
      throw error;
    }
  }

  followWork(event: HarnessEvent): void {
    if (event.type === 'owner.told' && !event.data.workGoesOn) this.#rest(event.goalId);
    if (event.type !== 'goal.paused') return;
    if (event.data.reason === 'stoppedByOwner') void this.close(event.goalId);
    else this.#rest(event.goalId);
  }

  #rest(goalId: string): void {
    const use = this.#use;
    if (use?.goalId !== goalId) return;
    use.isResting = true;
    clearTimeout(this.#restTimer);
    this.#restTimer = setTimeout(() => void this.close(goalId), REST_LIMIT_MS).unref();
  }

  async close(goalId: string): Promise<void> {
    if (this.#use?.goalId === goalId) await this.#end(this.#use);
  }

  #keepAwake(use: Use): void {
    use.isResting = false;
    clearTimeout(this.#restTimer);
  }

  async #end(use: Use | null): Promise<void> {
    if (!use) return;
    if (this.#use === use) this.#use = null;
    clearTimeout(this.#restTimer);
    await use.session?.close();
  }
}

function describeMissingKit(kit: NocaKit): string {
  const { state, problem } = kit.readState();
  if (state === 'installing') return 'Mica still downloads NOCA, the part that controls the browser.';
  return `NOCA, the part that controls the browser, is not on this computer. ${problem}`.trim();
}
