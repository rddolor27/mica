import type { HarnessEvent } from '../shared/events.ts';
import {
  applyEvent,
  hasStoppedByItself,
  needsOwner,
  type GoalView,
} from '../shared/goalView.ts';
import { groupByProject } from '../shared/projects.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { showOffice } from './office/office.ts';
import { showPagePanel } from './pagePanel.ts';
import { chooseProject, readChosenProject } from './projectFields.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showTeam } from './sidebar.ts';
import { showSpending } from './spending/spending.ts';
import { prepareTalkTabs, showTalkTabs } from './talkTabs.ts';

const goals = new Map<string, GoalView>();
let teamInfo = await fetchTeamInfo();
let isCaughtUp = false;
let lastOpenProject: string | undefined;

prepareSettings(async () => {
  teamInfo = await fetchTeamInfo();
  showEverything();
});
prepareTalkTabs();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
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

function startIdea(projectName: string | undefined): void {
  openGoal('');
  if (projectName !== undefined) {
    chooseProject(projectName);
    showEverything();
  }
  document.getElementById('idea')?.focus();
}

function showEverything(): void {
  const goal = goals.get(location.hash.slice(1));
  const oldestFirst = [...goals.values()];
  const projects = groupByProject(oldestFirst);
  const waitingCount = oldestFirst.filter(
    (candidate) => needsOwner(candidate) || hasStoppedByItself(candidate),
  ).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Agent harness` : 'Agent harness';
  if (goal) lastOpenProject = goal.project;
  showGoalList(projects, goal?.id ?? null);
  findElement('fake-notice').hidden = !teamInfo.usesFakeModel;
  showTeam(teamInfo, goal);
  showSpending(teamInfo.limits, goal, oldestFirst);
  showTalkTabs(goal);
  showPagePanel(goal);
  showActionArea(goal, {
    mostAtOnce: teamInfo.mostAtOnce,
    projectNames: projects.map(({ name }) => name),
    openGoal,
    showChosenProject: showEverything,
  });
  showConversation(goal);
  showOffice({
    teamInfo,
    projects,
    openGoal: goal,
    openProjectName: goal?.project ?? (readChosenProject() || 'New project'),
    startIdea,
  });
}
