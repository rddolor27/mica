import type { AnswerListener } from './terminalChat.ts';

const CONTROL_CODES = /[\p{Cc}--[\n\t]]/gv;
const CLEAR_LINE = '\r\u001B[K';

export function removeControlCodes(text: string): string {
  return text.replace(CONTROL_CODES, '');
}

export class WaitingLine {
  #isShown = false;

  show(text: string): void {
    if (!process.stderr.isTTY) return;
    process.stderr.write(`${CLEAR_LINE}${text}...`);
    this.#isShown = true;
  }

  clear(): void {
    if (this.#isShown) process.stderr.write(CLEAR_LINE);
    this.#isShown = false;
  }
}

export class AnswerPrinter implements AnswerListener {
  readonly #waitingLine = new WaitingLine();
  #printed = '';

  showWait = (text: string): void => {
    if (this.#printed === '') this.#waitingLine.show(text);
  };

  showAnswer = (textSoFar: string): void => {
    const text = removeControlCodes(textSoFar);
    if (this.#printed.startsWith(text)) return;
    this.#waitingLine.clear();
    const isContinued = text.startsWith(this.#printed);
    process.stdout.write(isContinued ? text.slice(this.#printed.length) : `\n\n${text}`);
    this.#printed = text;
  };

  finish(): void {
    this.#waitingLine.clear();
    if (this.#printed !== '') process.stdout.write('\n');
  }
}
