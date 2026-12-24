import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import { type ProgramStart, stopBeforeExit, stopWithItsChildren } from '../programs.ts';
import { startBrowser } from './browserProgram.ts';
import { DevTools } from './devTools.ts';
import type { NocaClient } from './noca/nocaClient.ts';
import { startNoca } from './noca/nocaService.ts';
import { WebGate } from './webGate.ts';

export type OpenedSession = { ok: true; session: WebSession };

export class WebSession {
  readonly gate: WebGate;
  readonly pages: NocaClient;
  readonly devTools: DevTools;
  tabId = '';
  readonly #parts: SessionParts;

  constructor(parts: SessionParts, pages: NocaClient, devTools: DevTools) {
    this.gate = parts.gate;
    this.pages = pages;
    this.devTools = devTools;
    this.#parts = parts;
  }

  get isOpen(): boolean {
    return this.#parts.areRunning;
  }

  async close(): Promise<void> {
    this.devTools.close();
    await this.#parts.close();
  }
}

export async function openWebSession(
  program: ProgramStart,
  sessionsFolder: string,
  signal: AbortSignal,
): Promise<OpenedSession | Refusal> {
  const parts = new SessionParts(join(sessionsFolder, randomUUID()));
  try {
    const opened = await startParts(parts, program, signal);
    if (!opened.ok) await parts.close();
    return opened;
  } catch (error) {
    await parts.close();
    throw error;
  }
}

export async function deleteSessionFiles(folder: string): Promise<void> {
  try {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    console.error(error);
  }
}

async function startParts(
  parts: SessionParts,
  program: ProgramStart,
  signal: AbortSignal,
): Promise<OpenedSession | Refusal> {
  const { folder, gate, keepTrack } = parts;
  await mkdir(folder, { recursive: true });
  const browser = await startBrowser(await gate.open(), folder, keepTrack, signal);
  if (!browser.ok) return browser;
  const devTools = new DevTools(browser.devToolsAddress);
  if (!(await devTools.waitUntilOpen())) return refuse('The browser closed while it was starting.');
  const noca = await startNoca(program, browser.address, folder, keepTrack, signal);
  if (!noca.ok) return noca;
  return { ok: true, session: new WebSession(parts, noca.client, devTools) };
}

class SessionParts {
  readonly folder: string;
  readonly gate = new WebGate();
  readonly #children = new Set<ChildProcess>();
  #hasLostChild = false;

  constructor(folder: string) {
    this.folder = folder;
    process.once('exit', this.#stopWithApp);
  }

  get areRunning(): boolean {
    return !this.#hasLostChild;
  }

  readonly keepTrack = (child: ChildProcess): void => {
    const forget = () => {
      this.#children.delete(child);
      this.#hasLostChild = true;
    };
    this.#children.add(child);
    child.once('exit', forget);
    child.once('error', forget);
  };

  async close(): Promise<void> {
    process.off('exit', this.#stopWithApp);
    const endings = [...this.#children].map((child) => waitForEnd(child));
    for (const child of this.#children) stopWithItsChildren(child);
    await Promise.all(endings);
    this.gate.close();
    await deleteSessionFiles(this.folder);
  }

  readonly #stopWithApp = (): void => {
    for (const child of this.#children) stopBeforeExit(child);
  };
}

function waitForEnd(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => child.once('exit', () => resolve()));
}
