import { groupByProject } from '../shared/projects.ts';
import { listMembers } from '../shared/teamInfo.ts';
import { listTokenRecords } from '../shared/tokenUsage.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showOffice } from './office/office.ts';
import { followOfficeSetting, isOfficeOpen, prepareOfficePanel } from './office/officePanel.ts';
import { showPagePanel } from './pagePanel.ts';
import { chooseProject, readChosenProject } from './projectFields.ts';
import { fetchTeamInfo } from './requests.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showTeam } from './sidebar.ts';
import { listWaitingGoals } from './stages.ts';
import { prepareStartBackground } from './startBackground.ts';
import { showStatusLine } from './statusLine/statusLine.ts';
import { prepareTalkTabs, showTalkHeader } from './talkTabs.ts';
import { prepareWindowControls } from './topBar/windowControls.ts';
import { prepareUsage, showUsage } from './usage/usage.ts';

prepareWindowControls();
prepareStartBackground();
prepareOfficePanel(showEverything);
let teamInfo = await fetchTeamInfo();
let lastOpenProject: string | undefined;
let hasReadGoals = false;
const goals = followGoals({
  showGoals() {
    hasReadGoals = true;
    showEverything();
  },
  showConnection(isConnected) {
    findElement('connection-notice').hidden = isConnected;
  },
});

prepareSettings(async () => {
  teamInfo = await fetchTeamInfo();
  showEverything();
  followOfficeSetting(teamInfo.showsOffice);
}, listProjectNames);
prepareUsage(openGoal);
prepareTalkTabs();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
window.addEventListener('hashchange', showEverything);
followOfficeSetting(teamInfo.showsOffice);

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

function listProjectNames(): string[] {
  return groupByProject(goals.values()).map(({ name }) => name);
}

function listKnownFolders(): string[] {
  const folders = [...goals.values()].flatMap(({ folderWork }) => folderWork?.folder ?? []);
  return [...new Set(folders.toReversed())];
}

function showEverything(): void {
  if (!hasReadGoals) return;
  const goal = goals.get(location.hash.slice(1));
  const oldestFirst = [...goals.values()];
  const projects = groupByProject(oldestFirst);
  const waitingCount = listWaitingGoals(oldestFirst).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica` : 'Mica';
  if (goal) lastOpenProject = goal.project;
  showGoalList(projects, goal?.id ?? null);
  findElement('fake-notice').hidden = !teamInfo.usesFakeModel;
  showStatusLine(teamInfo.limits, goal, oldestFirst);
  showUsage(listTokenRecords(oldestFirst), teamInfo.modelLabels);
  showTalkHeader(goal);
  showPagePanel(goal);
  showActionArea(goal, {
    members: listMembers(teamInfo, goal?.project ?? ''),
    projectNames: listProjectNames(),
    knownFolders: listKnownFolders(),
    openGoal,
    showChosenProject: showEverything,
  });
  showConversation(goal);
  const openProjectName = goal?.project ?? (readChosenProject() || 'New project');
  showTeam(listMembers(teamInfo, openProjectName), goal);
  if (!isOfficeOpen()) return;
  showOffice({
    teamInfo,
    projects,
    openGoal: goal,
    openProjectName,
    startIdea,
  });
}
