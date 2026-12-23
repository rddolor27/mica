import { groupByProject } from '../shared/projects.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showOffice } from './office/office.ts';
import { showPagePanel } from './pagePanel.ts';
import { chooseProject, readChosenProject } from './projectFields.ts';
import { fetchTeamInfo } from './requests.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showTeam } from './sidebar.ts';
import { showSpending } from './spending/spending.ts';
import { countWaitingGoals } from './stages.ts';
import { prepareTalkTabs, showTalkTabs } from './talkTabs.ts';
import { prepareOfficePanel, showIdeasThatNeedOwner } from './topBar/officePanel.ts';
import { showTopBar } from './topBar/topBar.ts';
import { prepareWindowControls } from './topBar/windowControls.ts';

prepareWindowControls();
prepareOfficePanel();
let teamInfo = await fetchTeamInfo();
let lastOpenProject: string | undefined;
const goals = followGoals({
  showGoals: showEverything,
  showConnection(isConnected) {
    findElement('connection-notice').hidden = isConnected;
  },
});

prepareSettings(async () => {
  teamInfo = await fetchTeamInfo();
  showEverything();
});
prepareTalkTabs();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
window.addEventListener('hashchange', showEverything);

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
  const waitingCount = countWaitingGoals(oldestFirst);
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica` : 'Mica';
  showIdeasThatNeedOwner(waitingCount);
  showTopBar(goal);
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
