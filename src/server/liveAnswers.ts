import type { HarnessEvent } from '../shared/events.ts';
import type { LiveAnswer } from '../shared/liveAnswer.ts';
import { redactSecrets } from './secrets.ts';

const SHOW_EVERY_MS = 80;

type AnswerListener = (answer: LiveAnswer) => void;

type OpenAnswer = { text: string; timer: NodeJS.Timeout | null };

export class LiveAnswers {
  readonly #openAnswers = new Map<string, OpenAnswer>();
  readonly #listeners = new Set<AnswerListener>();

  show(goalId: string, text: string): void {
    const answer = this.#openAnswers.get(goalId) ?? { text, timer: null };
    this.#openAnswers.set(goalId, answer);
    answer.text = text;
    answer.timer ??= setTimeout(() => {
      answer.timer = null;
      const shown = describeAnswer(goalId, answer);
      for (const listener of this.#listeners) listener(shown);
    }, SHOW_EVERY_MS);
  }

  followWork({ type, goalId }: HarnessEvent): void {
    if (type !== 'model.responded' && type !== 'model.failed') return;
    const answer = this.#openAnswers.get(goalId);
    if (answer?.timer) clearTimeout(answer.timer);
    this.#openAnswers.delete(goalId);
  }

  listOpen(): LiveAnswer[] {
    return [...this.#openAnswers].map(([goalId, answer]) => describeAnswer(goalId, answer));
  }

  subscribe(listener: AnswerListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

function describeAnswer(goalId: string, { text }: OpenAnswer): LiveAnswer {
  return { goalId, text: redactSecrets(text) };
}
