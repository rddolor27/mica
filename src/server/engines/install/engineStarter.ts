import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { connect } from 'node:net';
import { cleanErrorDetail } from '../../providers/shared/answerParts.ts';
import {
  type ProgramStart,
  startProgram,
  stopBeforeExit,
  stopWithItsChildren,
} from '../../programs.ts';

const MAX_REMEMBERED_LENGTH = 4000;
const PORT_CHECK_LIMIT_MS = 1000;

export class EngineStarter {
  readonly #started = new Map<string, ChildProcess>();
  readonly #starting = new Set<string>();
  readonly #problems = new Map<string, string>();

  constructor() {
    process.once('exit', () => {
      for (const child of this.#started.values()) stopBeforeExit(child);
    });
  }

  isStarted(engineFolder: string): boolean {
    return this.#started.has(engineFolder) || this.#starting.has(engineFolder);
  }

  readProblem(engineFolder: string): string {
    return this.#problems.get(engineFolder) ?? '';
  }

  async start(program: ProgramStart, address: string): Promise<void> {
    const { folder } = program;
    this.#problems.delete(folder);
    this.#starting.add(folder);
    const isTaken = await isPortTaken(address);
    this.#starting.delete(folder);
    if (isTaken) {
      const { port } = new URL(address);
      this.#problems.set(folder, `Another program already uses port ${port}. Close it, then try again.`);
      return;
    }
    const child = startProgram(program);
    let lastOutput = '';
    const remember = (text: string) => {
      lastOutput = (lastOutput + text).slice(-MAX_REMEMBERED_LENGTH);
    };
    child.stdin.end();
    child.stdout.setEncoding('utf8').on('data', remember);
    child.stderr.setEncoding('utf8').on('data', remember);
    child.on('error', ({ message }) => remember(`\n${message}`));
    child.on('close', () => {
      if (this.#started.get(folder) !== child) return;
      this.#started.delete(folder);
      const lastLine = lastOutput.trim().split('\n').at(-1) ?? '';
      this.#problems.set(folder, `It stopped by itself. ${cleanErrorDetail(lastLine)}`.trim());
    });
    this.#started.set(folder, child);
  }

  async stop(engineFolder: string): Promise<void> {
    const child = this.#started.get(engineFolder);
    if (!child) return;
    this.#started.delete(engineFolder);
    const closing = once(child, 'close');
    stopWithItsChildren(child);
    await closing;
  }
}

export function isPortTaken(address: string): Promise<boolean> {
  const { hostname, port } = new URL(address);
  return new Promise((resolve) => {
    const socket = connect({ host: hostname, port: Number(port), timeout: PORT_CHECK_LIMIT_MS });
    const finish = (isTaken: boolean) => {
      socket.destroy();
      resolve(isTaken);
    };
    socket.on('connect', () => finish(true));
    socket.on('error', () => finish(false));
    socket.on('timeout', () => finish(false));
  });
}
