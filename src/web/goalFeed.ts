import type { HarnessEvent } from '../shared/events.ts';
import { applyEvent, type GoalView } from '../shared/goalView.ts';

type FeedListener = {
  showGoals(): void;
  showConnection(isConnected: boolean): void;
};

export function followGoals(listener: FeedListener): ReadonlyMap<string, GoalView> {
  const goals = new Map<string, GoalView>();
  let isCaughtUp = false;

  const events = new EventSource('/api/events');
  events.addEventListener('message', ({ data }: MessageEvent<string>) => {
    const event: HarnessEvent = JSON.parse(data);
    goals.set(event.goalId, applyEvent(goals.get(event.goalId), event));
    if (isCaughtUp) listener.showGoals();
  });
  events.addEventListener('caughtUp', () => {
    isCaughtUp = true;
    listener.showGoals();
  });
  events.addEventListener('open', () => listener.showConnection(true));
  events.addEventListener('error', () => listener.showConnection(false));

  return goals;
}
