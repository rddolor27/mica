import { separatePrompts } from '../shared/goalView.ts';
import { groupByProject } from '../shared/projects.ts';
import { listMembers } from '../shared/teamInfo.ts';
import { showActionArea } from './actionArea.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showOffice } from './office/office.ts';
import {
  followOfficeSetting,
  followWorkSection,
  isOfficeOpen,
  prepareOfficePanel,
} from './office/officePanel.ts';
import { showPagePanel } from './pagePanel.ts';
import { chooseProject, readChosenProject } from './projectFields.ts';
import { fetchTeamInfo } from './requests.ts';
import { openNewPrompt, openWork, readOpenPlace, showSections } from './sections.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showPromptList, showTeam } from './sidebar.ts';
import { listWaitingGoals } from './stages.ts';
import { prepareStartBackground } from './startBackground.ts';
import { showStatusLine } from './statusLine/statusLine.ts';
import { prepareTalkTabs, showTalkHeader } from './talkTabs.ts';
import { prepareWindowControls } from './topBar/windowControls.ts';
import { createUsagePage } from './usage/usage.ts';

prepareWindowControls();
prepareStartBackground();
prepareOfficePanel(showEverything);
let teamInfo = await fetchTeamInfo();
let lastOpenProject: string | undefined;
let hasReadGoals = false;
const usagePage = createUsagePage(openGoal);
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
prepareTalkTabs();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
findElement('new-prompt').addEventListener('click', startPrompt);
window.addEventListener('hashchange', showEverything);
followOfficeSetting(teamInfo.showsOffice);

function openGoal(goalId: string): void {
  openWork(goalId);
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

function startPrompt(): void {
  openNewPrompt();
  showEverything();
  document.getElementById('prompt')?.focus();
}

function listProjectNames(): string[] {
  return groupByProject(separatePrompts(goals.values()).ideas).map(({ name }) => name);
}

function listKnownFolders(): string[] {
  const folders = [...goals.values()].flatMap(({ soloWork }) => soloWork?.folder ?? []);
  return [...new Set(folders.toReversed())];
}

function showEverything(): void {
  if (!hasReadGoals) return;
  const openPlace = readOpenPlace(goals);
  const { goal, workSection, isUsageOpen } = openPlace;
  const oldestFirst = [...goals.values()];
  const { ideas, prompts } = separatePrompts(oldestFirst);
  const projects = groupByProject(ideas);
  const waitingCount = listWaitingGoals(oldestFirst).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica` : 'Mica';
  if (goal && workSection === 'harness') lastOpenProject = goal.project;
  showSections(openPlace);
  showGoalList(projects, goal?.id ?? null);
  showPromptList(prompts, goal?.id ?? null);
  findElement('fake-notice').hidden = !teamInfo.usesFakeModel || workSection === 'prompt';
  showStatusLine(teamInfo.limits, isUsageOpen ? undefined : goal, oldestFirst);
  findElement('panes').inert = isUsageOpen;
  if (isUsageOpen) usagePage.showWorkOf(oldestFirst, teamInfo.modelLabels);
  else usagePage.hide();
  showTalkHeader(goal, workSection);
  showPagePanel(goal);
  showActionArea(goal, {
    workSection,
    members: listMembers(teamInfo, goal?.project ?? ''),
    modelLabels: teamInfo.modelLabels,
    projectNames: listProjectNames(),
    knownFolders: listKnownFolders(),
    lastPromptModelId: prompts.at(-1)?.soloWork?.promptModelId ?? null,
    openGoal,
    showChosenProject: showEverything,
  });
  showConversation(goal, teamInfo.modelLabels);
  const openProjectName = goal?.project ?? (readChosenProject() || 'New project');
  showTeam(listMembers(teamInfo, openProjectName), goal);
  followWorkSection(workSection);
  if (!isOfficeOpen()) return;
  showOffice({
    teamInfo,
    projects,
    prompts,
    openGoal: goal,
    openProjectName,
    startIdea,
  });
}
