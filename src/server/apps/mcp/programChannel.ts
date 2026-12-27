import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { createLineReader } from '../../liveLines.ts';
import {
  type ProgramStart,
  startProgram,
  stopBeforeExit,
  stopWithItsChildren,
} from '../../programs.ts';
import { isRecord, parseJson } from '../../providers/shared/answerParts.ts';
import {
  answerRequestOfApp,
  type AppChannel,
  type AppFailure,
  type AppMessage,
  type AppNotice,
  type AppReply,
  describeAbort,
  failApp,
  MAX_MESSAGE_LENGTH,
  type NoticeListener,
  readNotice,
  readReplyTo,
  writeNotice,
  writeRequest,
} from './appChannel.ts';

const KEPT_LOG_LENGTH = 2000;
const SHOWN_LOG_LENGTH = 600;
const LAST_WORDS_MS = 300;
const GOODBYE_MS = 1500;

export class ProgramChannel implements AppChannel {
  readonly cancelsByClosing = false;
  readonly #child: ChildProcessWithoutNullStreams;
  readonly #waiting = new Map<number, (reply: AppReply) => void>();
  readonly #noteNotice: NoticeListener;
  readonly #readText: (text: string) => void;
  readonly #ended: Promise<void>;
  #openLineLength = 0;
  #log = '';
  #failure: AppFailure | null = null;

  constructor(start: ProgramStart, noteNotice: NoticeListener) {
    this.#noteNotice = noteNotice;
    this.#readText = createLineReader((line) => this.#readLine(line));
    this.#child = startProgram(start);
    this.#child.stdout.setEncoding('utf8').on('data', (text: string) => this.#collect(text));
    this.#child.stderr.setEncoding('utf8').on('data', (text: string) => {
      this.#log = (this.#log + text).slice(-KEPT_LOG_LENGTH);
    });
    this.#child.stdin.on('error', (error) => this.#end(`It stopped reading. ${error.message}`));
    this.#ended = new Promise((resolve) => {
      this.#child.once('error', (error) => {
        this.#end(`It could not be started. ${error.message}`);
        resolve();
      });
      this.#child.once('exit', (exitCode) => {
        resolve();
        void wait(LAST_WORDS_MS).then(() => this.#end(describeEnd(exitCode)));
      });
    });
  }

  get isOpen(): boolean {
    return this.#failure === null;
  }

  send(message: AppMessage, signal: AbortSignal): Promise<AppReply> {
    if (this.#failure) return Promise.resolve(this.#failure);
    if (signal.aborted) return Promise.resolve(describeAbort(signal));
    return new Promise((resolve) => {
      const giveUp = () => finish(describeAbort(signal));
      const finish = (reply: AppReply) => {
        this.#waiting.delete(message.id);
        signal.removeEventListener('abort', giveUp);
        resolve(reply);
      };
      this.#waiting.set(message.id, finish);
      signal.addEventListener('abort', giveUp);
      this.#write(writeRequest(message));
    });
  }

  async notify(notice: AppNotice): Promise<void> {
    this.#write(writeNotice(notice));
  }

  async close(): Promise<void> {
    this.#failure ??= failApp('lost', 'It was closed.');
    if (this.#hasExited()) return;
    this.#child.stdin.end();
    await Promise.race([this.#ended, wait(GOODBYE_MS)]);
    if (this.#hasExited()) return;
    stopWithItsChildren(this.#child);
    await this.#ended;
  }

  closeAtOnce(): void {
    if (!this.#hasExited()) stopBeforeExit(this.#child);
  }

  #hasExited(): boolean {
    const { pid, exitCode, signalCode } = this.#child;
    return pid === undefined || exitCode !== null || signalCode !== null;
  }

  #write(line: string): void {
    if (this.isOpen) this.#child.stdin.write(`${line}\n`);
  }

  #collect(text: string): void {
    const lastBreak = text.lastIndexOf('\n');
    this.#openLineLength =
      lastBreak === -1 ? this.#openLineLength + text.length : text.length - lastBreak;
    if (this.#openLineLength <= MAX_MESSAGE_LENGTH) return this.#readText(text);
    this.#end('It sent a message that is too long.');
    stopWithItsChildren(this.#child);
  }

  #readLine(line: string): void {
    const message = parseJson(line);
    if (!isRecord(message)) return;
    const answer = answerRequestOfApp(message);
    if (answer !== null) return this.#write(answer);
    const notice = readNotice(message);
    if (notice !== null) return this.#noteNotice(notice);
    if (typeof message.id !== 'number') return;
    const reply = readReplyTo(message.id, message);
    if (reply) this.#waiting.get(message.id)?.(reply);
  }

  #end(reason: string): void {
    const log = this.#log.trim().slice(-SHOWN_LOG_LENGTH);
    this.#failure ??= failApp('lost', log === '' ? reason : `${reason} Its last words: ${log}`);
    for (const finish of [...this.#waiting.values()]) finish(this.#failure);
  }
}

function describeEnd(exitCode: number | null): string {
  return exitCode === null ? 'The program was stopped.' : `The program ended with code ${exitCode}.`;
}
