import { stripVTControlCharacters } from 'node:util';
import { startCommand, stopBeforeExit, stopWithItsChildren } from '../programs.ts';

const KEPT_AT_START = 3000;
const KEPT_AT_END = 9000;
const LAST_OUTPUT_WAIT_MS = 1000;

export type CommandEnd = { exitCode: number | null; output: string; problem: string | null };

export function runCommand(
  command: string,
  folder: string,
  timeLimitMs: number,
  signal: AbortSignal,
): Promise<CommandEnd> {
  return new Promise((resolve) => {
    const child = startCommand(command, folder);
    const output = new KeptOutput();
    let problem: string | null = null;

    const stop = (reason: string) => {
      problem ??= reason;
      stopWithItsChildren(child);
    };
    const stopForOwner = () => stop('The command was stopped before it finished.');
    const stopWithApp = () => stopBeforeExit(child);
    const timer = setTimeout(
      () => stop(`The command was stopped, because it took longer than ${timeLimitMs / 60_000} minutes.`),
      timeLimitMs,
    );
    const finish = (exitCode: number | null) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stopForOwner);
      process.off('exit', stopWithApp);
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({ exitCode: problem ? null : exitCode, output: output.read(), problem });
    };

    signal.addEventListener('abort', stopForOwner);
    process.once('exit', stopWithApp);
    child.stdout.setEncoding('utf8').on('data', (text) => output.add(text));
    child.stderr.setEncoding('utf8').on('data', (text) => output.add(text));
    child.stdin.end();
    child.on('error', ({ message }) => {
      problem ??= `The command could not start: ${message}`;
      finish(null);
    });
    child.on('exit', (exitCode) => {
      const lastOutputTimer = setTimeout(() => finish(exitCode), LAST_OUTPUT_WAIT_MS);
      child.on('close', () => {
        clearTimeout(lastOutputTimer);
        finish(exitCode);
      });
    });
    if (signal.aborted) stopForOwner();
  });
}

class KeptOutput {
  #start = '';
  #end = '';
  #leftOutCount = 0;

  add(text: string): void {
    const roomAtStart = KEPT_AT_START - this.#start.length;
    this.#start += text.slice(0, roomAtStart);
    const end = this.#end + text.slice(roomAtStart);
    this.#leftOutCount += Math.max(0, end.length - KEPT_AT_END);
    this.#end = end.slice(-KEPT_AT_END);
  }

  read(): string {
    const middle =
      this.#leftOutCount > 0 ? `\n\n(${this.#leftOutCount} characters are left out here)\n\n` : '';
    return stripVTControlCharacters(this.#start + middle + this.#end)
      .replaceAll('\r\n', '\n')
      .trim();
  }
}
