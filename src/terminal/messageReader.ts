import { createInterface, type Interface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';

const PASTE_PAUSE_MS = 50;

export class MessageReader {
  readonly #terminal: Interface;
  readonly #lines: string[] = [];
  #isClosed = false;
  #noteInput: () => void = () => {};

  constructor(interrupt: () => void) {
    this.#terminal = createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: '> ',
    });
    this.#terminal.on('line', (line) => {
      this.#lines.push(line);
      this.#noteInput();
    });
    this.#terminal.on('close', () => {
      this.#isClosed = true;
      this.#noteInput();
    });
    this.#terminal.on('SIGINT', interrupt);
  }

  async readMessage(): Promise<string | null> {
    if (!this.#isClosed) this.#terminal.prompt();
    if (this.#lines.length === 0) await this.#waitForInput();
    await wait(PASTE_PAUSE_MS);
    while (this.#terminal.line !== '' && !this.#isClosed) {
      await this.#waitForInput();
      await wait(PASTE_PAUSE_MS);
    }
    const lines = this.#lines.splice(0);
    return lines.length === 0 && this.#isClosed ? null : lines.join('\n').trim();
  }

  close(): void {
    this.#terminal.close();
  }

  async #waitForInput(): Promise<void> {
    if (this.#isClosed) return;
    await new Promise<void>((resolve) => {
      this.#noteInput = resolve;
    });
  }
}
