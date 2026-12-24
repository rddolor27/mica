import { request as sendRequest } from 'node:https';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  type JsonRecord,
  parseJson,
} from '../../providers/shared/answerParts.ts';

const ANSWER_LIMIT_MS = 60_000;

export type NocaConnection = { port: number; certificate: string; token: string };

export type NocaReply<T> = { ok: true; value: T } | { ok: false; message: string };

export type PageState = {
  tabId: string;
  address: string;
  title: string;
  content: string;
  pixelsAbove: number;
  pixelsBelow: number;
};

export type ListOption = { index: string; text: string };

export class NocaClient {
  readonly #connection: NocaConnection;
  #sessionId = '';

  constructor(connection: NocaConnection) {
    this.#connection = connection;
  }

  async isReady(): Promise<boolean> {
    const reply = await this.#send('GET', '/health');
    return reply.ok && isRecord(reply.value) && reply.value.status === 'healthy';
  }

  async startSession(): Promise<NocaReply<null>> {
    const reply = await this.#send('POST', '/session/initiate', {});
    if (!reply.ok) return reply;
    if (!isRecord(reply.value) || typeof reply.value.session_id !== 'string') return failAsUnreadable();
    this.#sessionId = reply.value.session_id;
    return { ok: true, value: null };
  }

  openAddress(url: string): Promise<NocaReply<unknown>> {
    return this.#act('/navigation/go_to_url', { url });
  }

  goBack(): Promise<NocaReply<unknown>> {
    return this.#act('/navigation/go_back');
  }

  press(element: number): Promise<NocaReply<unknown>> {
    return this.#act('/interaction/click_element', { index: element });
  }

  fillIn(element: number, text: string): Promise<NocaReply<unknown>> {
    return this.#act('/interaction/input_text', { index: element, text });
  }

  choose(element: number, option: ListOption): Promise<NocaReply<unknown>> {
    return this.#act('/interaction/select_dropdown_option', {
      index: element,
      option_index: option.index,
    });
  }

  async listOptions(element: number): Promise<NocaReply<ListOption[]>> {
    const reply = await this.#act('/interaction/get_dropdown_options', { index: element });
    if (!reply.ok) return reply;
    const options = isRecord(reply.value) ? readJsonOrValue(reply.value.options) : null;
    if (!isRecordList(options)) return failAsUnreadable();
    return {
      ok: true,
      value: options.map(({ index, text }) => ({ index: String(index), text: String(text) })),
    };
  }

  async readPage(): Promise<NocaReply<PageState>> {
    const reply = await this.#act('/state/get_current_state');
    if (!reply.ok) return reply;
    const page = isRecord(reply.value) ? readPageState(reply.value) : null;
    return page ? { ok: true, value: page } : failAsUnreadable();
  }

  async #act(path: string, input: JsonRecord = {}): Promise<NocaReply<unknown>> {
    const reply = await this.#send('POST', path, { session_id: this.#sessionId, ...input });
    if (!reply.ok) return reply;
    return isRecord(reply.value) ? { ok: true, value: reply.value.result } : failAsUnreadable();
  }

  #send(method: string, path: string, input?: JsonRecord): Promise<NocaReply<unknown>> {
    const { port, certificate, token } = this.#connection;
    return new Promise((resolve) => {
      const outgoing = sendRequest(
        {
          host: '127.0.0.1',
          servername: 'localhost',
          port,
          method,
          path,
          ca: certificate,
          signal: AbortSignal.timeout(ANSWER_LIMIT_MS),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        },
        (answer) => {
          let text = '';
          answer.setEncoding('utf8').on('data', (part) => (text += part));
          answer.on('end', () => resolve(readAnswer(answer.statusCode ?? 0, text)));
          answer.on('error', () => resolve(failAsSilent()));
        },
      );
      outgoing.on('error', () => resolve(failAsSilent()));
      outgoing.end(input && JSON.stringify(input));
    });
  }
}

function readAnswer(status: number, text: string): NocaReply<unknown> {
  const value = parseJson(text);
  if (status === 200) return value === undefined ? failAsUnreadable() : { ok: true, value };
  const detail = isRecord(value) && typeof value.detail === 'string' ? value.detail : '';
  return { ok: false, message: cleanErrorDetail(detail) || `NOCA answered with code ${status}.` };
}

function readPageState(state: JsonRecord): PageState | null {
  const { url, title, interactive_elements, current_target_id, scroll_info } = state;
  if (typeof url !== 'string' || typeof interactive_elements !== 'string') return null;
  const scrolling = isRecord(scroll_info) ? scroll_info : {};
  return {
    tabId: typeof current_target_id === 'string' ? current_target_id : '',
    address: url,
    title: typeof title === 'string' ? title : '',
    content: interactive_elements,
    pixelsAbove: Number(scrolling.pixels_above) || 0,
    pixelsBelow: Number(scrolling.pixels_below) || 0,
  };
}

function readJsonOrValue(value: unknown): unknown {
  return typeof value === 'string' ? parseJson(value) : value;
}

function failAsUnreadable(): NocaReply<never> {
  return { ok: false, message: 'NOCA sent an answer that Mica cannot read.' };
}

function failAsSilent(): NocaReply<never> {
  return { ok: false, message: 'NOCA did not answer.' };
}
