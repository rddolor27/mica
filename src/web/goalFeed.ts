import type { HarnessEvent } from '../shared/events.ts';
import { applyEvent, type GoalView } from '../shared/goalView.ts';
import type { LiveAnswer } from '../shared/liveAnswer.ts';

const ANSWER_ENDS: HarnessEvent['type'][] = ['owner.told', 'model.failed', 'run.ended'];

type FeedListener = {
  showGoals(): void;
  showConnection(isConnected: boolean): void;
  showLiveAnswer?(goalId: string): void;
};

type GoalFeed = {
  goals: ReadonlyMap<string, GoalView>;
  liveAnswers: ReadonlyMap<string, string>;
};

export function followGoals(listener: FeedListener): GoalFeed {
  const goals = new Map<string, GoalView>();
  const liveAnswers = new Map<string, string>();
  let isCaughtUp = false;

  const events = new EventSource('/api/events');
  events.addEventListener('message', ({ data }: MessageEvent<string>) => {
    const event: HarnessEvent = JSON.parse(data);
    goals.set(event.goalId, applyEvent(goals.get(event.goalId), event));
    if (ANSWER_ENDS.includes(event.type)) liveAnswers.delete(event.goalId);
    if (isCaughtUp) listener.showGoals();
  });
  events.addEventListener('liveAnswer', ({ data }: MessageEvent<string>) => {
    const { goalId, text }: LiveAnswer = JSON.parse(data);
    liveAnswers.set(goalId, text);
    if (isCaughtUp) listener.showLiveAnswer?.(goalId);
  });
  events.addEventListener('caughtUp', () => {
    isCaughtUp = true;
    listener.showGoals();
  });
  events.addEventListener('open', () => listener.showConnection(true));
  events.addEventListener('error', () => listener.showConnection(false));

  return { goals, liveAnswers };
}
