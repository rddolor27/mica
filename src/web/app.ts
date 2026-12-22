import type { HarnessEvent } from '../shared/events.ts';
import { applyEvent, needsOwner, type GoalView } from '../shared/goalView.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { showPagePanel } from './pagePanel.ts';
import { showGoalList, showTeam } from './sidebar.ts';

const goals = new Map<string, GoalView>();
const response = await fetch('/api/team');
const teamInfo: TeamInfo = await response.json();
let isCaughtUp = false;

findElement('fake-notice').hidden = !teamInfo.usesFakeModel;
findElement('new-idea').addEventListener('click', () => {
  openGoal('');
  document.getElementById('idea')?.focus();
});
window.addEventListener('hashchange', showEverything);

const events = new EventSource('/api/events');
events.addEventListener('message', ({ data }: MessageEvent<string>) => {
  const event: HarnessEvent = JSON.parse(data);
  goals.set(event.goalId, applyEvent(goals.get(event.goalId), event));
  if (isCaughtUp) showEverything();
});
events.addEventListener('caughtUp', () => {
  isCaughtUp = true;
  showEverything();
});
events.addEventListener('open', () => {
  findElement('connection-notice').hidden = true;
});
events.addEventListener('error', () => {
  findElement('connection-notice').hidden = false;
});

function openGoal(goalId: string): void {
  location.hash = goalId;
  showEverything();
}

function showEverything(): void {
  const selectedId = location.hash.slice(1);
  const goal = goals.get(selectedId);
  const newestFirst = [...goals.values()].reverse();
  const waitingCount = newestFirst.filter(needsOwner).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Agent harness` : 'Agent harness';
  showGoalList(newestFirst, goal?.id ?? null);
  showTeam(teamInfo, goal);
  showPagePanel(goal);
  showActionArea(goal, openGoal);
  showConversation(goal);
}
