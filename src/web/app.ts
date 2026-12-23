import type { HarnessEvent } from '../shared/events.ts';
import {
  applyEvent,
  hasStoppedByItself,
  needsOwner,
  type GoalView,
} from '../shared/goalView.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { createElement, findElement } from './dom.ts';
import { showOffice } from './office/office.ts';
import { showPagePanel } from './pagePanel.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showTeam } from './sidebar.ts';
import { showSpending } from './spending/spending.ts';

const goals = new Map<string, GoalView>();
let teamInfo = await fetchTeamInfo();
let isCaughtUp = false;

prepareSettings(async () => {
  teamInfo = await fetchTeamInfo();
  showEverything();
});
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

async function fetchTeamInfo(): Promise<TeamInfo> {
  const response = await fetch('/api/team');
  return response.json();
}

function openGoal(goalId: string): void {
  location.hash = goalId;
  showEverything();
}

function showEverything(): void {
  const selectedId = location.hash.slice(1);
  const goal = goals.get(selectedId);
  const newestFirst = [...goals.values()].reverse();
  const goalInOffice = goal ?? findBusyGoal(newestFirst);
  const waitingCount = newestFirst.filter(
    (candidate) => needsOwner(candidate) || hasStoppedByItself(candidate),
  ).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Agent harness` : 'Agent harness';
  showGoalList(newestFirst, goal?.id ?? null);
  findElement('fake-notice').hidden = !teamInfo.usesFakeModel;
  showOfficeNotice(goal ? undefined : goalInOffice);
  showTeam(teamInfo, goalInOffice);
  showOffice(teamInfo, goalInOffice);
  showSpending(teamInfo.limits, goal, newestFirst);
  showPagePanel(goal);
  showActionArea(goal, teamInfo.mostAtOnce, openGoal);
  showConversation(goal);
}

function findBusyGoal(newestFirst: GoalView[]): GoalView | undefined {
  return newestFirst.find(({ stage }) => stage === 'working') ?? newestFirst.find(needsOwner);
}

function showOfficeNotice(goal: GoalView | undefined): void {
  const notice = findElement('office-notice');
  notice.hidden = !goal;
  if (!goal) return;
  notice.replaceChildren(
    needsOwner(goal) ? 'The team waits for you in this idea: ' : 'The team is working on this idea: ',
    createElement('a', { href: `#${goal.id}`, textContent: goal.title }),
  );
}
