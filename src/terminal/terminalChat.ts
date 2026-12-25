import type { HarnessEvent } from '../shared/events.ts';
import { applyEvent, describeChatWait, type GoalView } from '../shared/goalView.ts';
import { askMica, followMica, NO_ANSWER_TEXT, type Reply } from './micaConnection.ts';

const ONLY_NEW_EVENTS = Number.MAX_SAFE_INTEGER;
const CLOSED_TEXT = 'Mica was closed before the answer was finished.';

export type AnswerListener = {
  showWait(text: string): void;
  showAnswer(textSoFar: string): void;
};

type Problem = string | null;

export class TerminalChat {
  readonly #modelId: string;
  #goalId: string | null = null;
  #lastSeenSeq = ONLY_NEW_EVENTS;
  #chat: GoalView | undefined;

  constructor(modelId: string) {
    this.#modelId = modelId;
  }

  async send(text: string, listener: AnswerListener): Promise<Problem> {
    const connection = new AbortController();
    try {
      return await this.#followAnswer(text, listener, connection.signal);
    } finally {
      connection.abort();
    }
  }

  async stopAnswer(): Promise<void> {
    if (this.#goalId !== null) await askMica(`/api/goals/${this.#goalId}/stop`, {});
  }

  async #followAnswer(
    text: string,
    listener: AnswerListener,
    signal: AbortSignal,
  ): Promise<Problem> {
    let isSent = false;
    for await (const news of followMica(this.#lastSeenSeq, signal)) {
      if (news.kind === 'caughtUp') {
        const reply = await this.#post(text);
        if (!reply.ok) return reply.message;
        isSent = true;
      } else if (news.kind === 'liveAnswer') {
        if (news.answer.goalId === this.#goalId) listener.showAnswer(news.answer.text);
      } else if (news.event.goalId === this.#goalId) {
        const chat = this.#noteEvent(news.event);
        if (!isSent) continue;
        if (chat.stage !== 'working') return showEnd(chat, listener);
        listener.showWait(describeChatWait(chat));
      }
    }
    return isSent ? CLOSED_TEXT : NO_ANSWER_TEXT;
  }

  #noteEvent(event: HarnessEvent): GoalView {
    this.#lastSeenSeq = event.seq;
    this.#chat = applyEvent(this.#chat, event);
    return this.#chat;
  }

  async #post(text: string): Promise<Reply<unknown>> {
    if (this.#goalId !== null) {
      return askMica(`/api/goals/${this.#goalId}/message`, { text, fileIds: [] });
    }
    const reply = await askMica<{ goalId: string }>('/api/chats', {
      text,
      modelId: this.#modelId,
      fileIds: [],
    });
    if (reply.ok) this.#goalId = reply.value.goalId;
    return reply;
  }
}

function showEnd({ conversation }: GoalView, { showAnswer }: AnswerListener): Problem {
  const lastQuestion = conversation.findLastIndex(({ kind }) => kind === 'ownerText');
  let problem: Problem = null;
  for (const item of conversation.slice(lastQuestion + 1)) {
    if (item.kind === 'ownerTold' || item.kind === 'answerCutOff') showAnswer(item.text);
    if (item.kind === 'paused') {
      problem = item.reason === 'stoppedByOwner' ? 'Stopped.' : item.message;
    }
  }
  return problem;
}
