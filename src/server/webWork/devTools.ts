import { isRecord, type JsonRecord, parseJson } from '../providers/shared/answerParts.ts';

const ANSWER_LIMIT_MS = 10_000;
const PRIVATE_WORLD = 'local-app';

export type ElementFacts = {
  pageAddress: string;
  tag: string;
  type: string;
  isOn: boolean;
  label: string;
  linkAddress: string;
  formAddress: string;
  isSecret: boolean;
};

export class DevTools {
  readonly #socket: WebSocket;
  readonly #waiting = new Map<number, (reply: JsonRecord | null) => void>();
  readonly #sessionIds = new Map<string, string>();
  #lastId = 0;

  constructor(address: string) {
    this.#socket = new WebSocket(address);
    this.#socket.addEventListener('message', ({ data }) => this.#takeMessage(String(data)));
    this.#socket.addEventListener('close', () => {
      for (const answer of this.#waiting.values()) answer(null);
    });
    this.#socket.addEventListener('error', leaveReasonToClose);
  }

  waitUntilOpen(): Promise<boolean> {
    return new Promise((resolve) => {
      this.#socket.addEventListener('open', () => resolve(true));
      this.#socket.addEventListener('close', () => resolve(false));
    });
  }

  close(): void {
    this.#socket.close();
  }

  async describeElement(tabId: string, elementId: number): Promise<ElementFacts | null> {
    const sessionId = await this.#joinTab(tabId);
    if (!sessionId) return null;
    const tree = await this.#send('Page.getFrameTree', {}, sessionId);
    const world = await this.#send(
      'Page.createIsolatedWorld',
      { frameId: readPath(tree, 'frameTree', 'frame', 'id'), worldName: PRIVATE_WORLD },
      sessionId,
    );
    const node = await this.#send(
      'DOM.resolveNode',
      { backendNodeId: elementId, executionContextId: world?.executionContextId },
      sessionId,
    );
    const facts = await this.#send(
      'Runtime.callFunctionOn',
      {
        objectId: readPath(node, 'object', 'objectId'),
        functionDeclaration: describeInPage.toString(),
        returnByValue: true,
      },
      sessionId,
    );
    const value = readPath(facts, 'result', 'value');
    return isRecord(value) ? (value as ElementFacts) : null;
  }

  async scroll(tabId: string, screens: number): Promise<void> {
    const sessionId = await this.#joinTab(tabId);
    if (!sessionId) return;
    const metrics = await this.#send('Page.getLayoutMetrics', {}, sessionId);
    const width = Number(readPath(metrics, 'cssVisualViewport', 'clientWidth')) || 0;
    const height = Number(readPath(metrics, 'cssVisualViewport', 'clientHeight')) || 0;
    const wheel = { type: 'mouseWheel', x: width / 2, y: height / 2, deltaX: 0, deltaY: screens * height };
    await this.#send('Input.dispatchMouseEvent', wheel, sessionId);
  }

  async #joinTab(tabId: string): Promise<string | null> {
    const known = this.#sessionIds.get(tabId);
    if (known) return known;
    const reply = await this.#send('Target.attachToTarget', { targetId: tabId, flatten: true });
    if (typeof reply?.sessionId !== 'string') return null;
    this.#sessionIds.set(tabId, reply.sessionId);
    return reply.sessionId;
  }

  #send(method: string, params: JsonRecord, sessionId?: string): Promise<JsonRecord | null> {
    if (this.#socket.readyState !== WebSocket.OPEN) return Promise.resolve(null);
    const id = ++this.#lastId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(null), ANSWER_LIMIT_MS);
      const finish = (reply: JsonRecord | null) => {
        clearTimeout(timer);
        this.#waiting.delete(id);
        resolve(reply);
      };
      this.#waiting.set(id, finish);
      this.#socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  #takeMessage(text: string): void {
    const message = parseJson(text);
    if (!isRecord(message)) return;
    const { id, result, method, params } = message;
    if (method === 'Target.detachedFromTarget' && isRecord(params)) {
      for (const [tabId, sessionId] of this.#sessionIds) {
        if (sessionId === params.sessionId) this.#sessionIds.delete(tabId);
      }
    }
    this.#waiting.get(Number(id))?.(isRecord(result) ? result : null);
  }
}

function readPath(value: unknown, ...names: string[]): unknown {
  return names.reduce((part, name) => (isRecord(part) ? part[name] : undefined), value);
}

function leaveReasonToClose(): void {}

function describeInPage(this: HTMLElement): ElementFacts {
  const maxLabelLength = 200;
  const secretUses = /password|one-time-code|^cc-/;
  const secretNames =
    /pass(word|code|wd)|\bpin\b|\bcvv|\bcvc|security.?code|card.?(number|no\b)|credit.?card|\biban\b|account.?number|\bssn\b|social.?security/i;
  const field = this as HTMLInputElement;
  const isField =
    this.isContentEditable || ['input', 'textarea', 'select'].includes(this.localName);
  const link = this.closest<HTMLAnchorElement>('a[href]');
  const form = field.form ?? this.closest('form');
  const readLabelText = (element: HTMLLabelElement) =>
    [...element.childNodes]
      .filter((part) => !part.contains(this))
      .map(({ textContent }) => textContent)
      .join(' ')
      .trim() || element.innerText;
  const label = [
    this.getAttribute('aria-label'),
    ...[...(field.labels ?? [])].map(readLabelText),
    field.placeholder,
    isField ? '' : this.innerText,
    this.title,
    this.localName === 'input' && ['submit', 'button', 'reset'].includes(field.type) && field.value,
    this.getAttribute('alt') ?? this.querySelector('img[alt]')?.getAttribute('alt'),
    field.name,
  ]
    .map((part) => (typeof part === 'string' ? part.replace(/\s+/g, ' ').trim() : ''))
    .find((part) => part !== '');
  const names = [label, field.name, this.id, field.placeholder].filter(Boolean).join(' | ');
  return {
    pageAddress: location.href,
    tag: this.localName,
    type: isField ? (this.isContentEditable ? 'text' : field.type) : '',
    isOn: field.checked === true,
    label: (label ?? '').slice(0, maxLabelLength),
    linkAddress: link?.href ?? '',
    formAddress: form ? new URL(form.getAttribute('action') ?? '', this.baseURI).href : '',
    isSecret:
      isField &&
      (field.type === 'password' ||
        secretUses.test(this.getAttribute('autocomplete') ?? '') ||
        getComputedStyle(this).getPropertyValue('-webkit-text-security') !== 'none' ||
        secretNames.test(names)),
  };
}
