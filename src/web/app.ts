import {
  type GoalView,
  separateChats,
  separateSessions,
  type WorkSection,
} from '../shared/goalView.ts';
import { FIRST_PROJECT, groupByProject } from '../shared/projects.ts';
import { listMembers } from '../shared/teamInfo.ts';
import { giveChatToTeam, hideActionArea, showActionArea } from './actionArea.ts';
import { createChatForm } from './chat/chatForm.ts';
import { createChatList } from './chat/chatList.ts';
import { followTalkEnd } from './chat/talkEnd.ts';
import { showMainColour } from './colour/mainColour.ts';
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
import { openStartPage, openWork, readOpenPlace, showSections } from './sections.ts';
import { prepareSettings } from './settings/settings.ts';
import { showGoalList, showTeam } from './sidebar.ts';
import { listWaitingGoals } from './stages.ts';
import { prepareStartBackground } from './startBackground.ts';
import { showStatusLine } from './statusLine/statusLine.ts';
import { prepareTalkTabs, showTalkHeader } from './talkTabs.ts';
import { prepareWindowControls } from './topBar/windowControls.ts';
import { createUsagePage } from './usage/usage.ts';

prepareWindowControls();
prepareOfficePanel(showEverything);
let teamInfo = await fetchTeamInfo();
showMainColour(teamInfo.mainColour);
prepareStartBackground();
let lastOpenProject: string | undefined;
let hasReadGoals = false;
const usagePage = createUsagePage(openGoal);
const chatForm = createChatForm(openGoal);
const chatList = createChatList((chatId) =>
  [...goals.values()].some(({ fromChat }) => fromChat?.chatId === chatId),
);
const { goals, liveAnswers } = followGoals({
  showGoals() {
    const isFirstLook = !hasReadGoals;
    hasReadGoals = true;
    showEverything();
    if (isFirstLook) chatForm.focus();
  },
  showConnection(isConnected) {
    findElement('connection-notice').hidden = isConnected;
  },
  showLiveAnswer(goalId) {
    const { goal } = readOpenPlace(goals);
    if (goal?.id === goalId) showTalk(goal);
  },
});

prepareSettings(async () => {
  teamInfo = await fetchTeamInfo();
  showMainColour(teamInfo.mainColour);
  showEverything();
  followOfficeSetting(teamInfo.showsOffice);
}, listProjectNames);
prepareTalkTabs();
followTalkEnd();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
findElement('new-session').addEventListener('click', startSession);
findElement('new-chat').addEventListener('click', startChat);
findElement('make-idea').addEventListener('click', startIdeaFromChat);
window.addEventListener('hashchange', showEverything);
followOfficeSetting(teamInfo.showsOffice);

function openGoal(goalId: string): void {
  openWork(goalId);
  showEverything();
}

function openStart(section: WorkSection): void {
  openStartPage(section);
  showEverything();
}

function startIdea(projectName: string | undefined): void {
  openStart('team');
  if (projectName !== undefined) {
    chooseProject(projectName);
    showEverything();
  }
  document.getElementById('idea')?.focus();
}

function startIdeaFromChat(): void {
  const { goal: chat } = readOpenPlace(goals);
  if (!chat) return;
  startIdea(lastOpenProject);
  giveChatToTeam(chat);
}

function startSession(): void {
  openStart('session');
  document.getElementById('session-text')?.focus();
}

function startChat(): void {
  openStart('chat');
  chatForm.focus();
}

function listProjectNames(): string[] {
  const { ideas, sessions } = separateSessions(separateChats(goals.values()).agentWork);
  const teamProjects = ideas.length > 0 ? ideas.map(({ project }) => project) : [FIRST_PROJECT];
  return [...new Set([...teamProjects, ...sessions.map(({ project }) => project)])];
}

function listKnownFolders(): string[] {
  const folders = [...goals.values()].flatMap(({ soloWork }) => soloWork?.folder ?? []);
  return [...new Set(folders.toReversed())];
}

function showTalk(goal: GoalView | undefined): void {
  showConversation(goal, teamInfo.modelLabels, goal && liveAnswers.get(goal.id));
}

function showEverything(): void {
  if (!hasReadGoals) return;
  const openPlace = readOpenPlace(goals);
  const { goal, workSection, isUsageOpen } = openPlace;
  const oldestFirst = [...goals.values()];
  const { agentWork, chats, deletedChats } = separateChats(oldestFirst);
  const { ideas, sessions } = separateSessions(agentWork);
  const waitingCount = listWaitingGoals(oldestFirst).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica` : 'Mica';
  if (goal && workSection === 'team') lastOpenProject = goal.project;
  showSections(openPlace);
  showGoalList('goal-list', groupByProject(ideas), goal?.id ?? null);
  showGoalList('session-list', groupByProject(sessions), goal?.id ?? null);
  chatList.show(chats, goal?.id ?? null);
  findElement('fake-notice').hidden = !teamInfo.usesFakeModel || workSection !== 'team';
  showStatusLine(teamInfo.limits, isUsageOpen ? undefined : goal, oldestFirst);
  findElement('panes').inert = isUsageOpen;
  if (isUsageOpen) usagePage.showWorkOf(oldestFirst, teamInfo.modelLabels);
  else usagePage.hide();
  showTalkHeader(goal, workSection);
  showPagePanel(goal);
  if (workSection === 'chat' && goal?.stage !== 'needsPermission') {
    const hasJustAnswered = findElement('action-area').contains(document.activeElement);
    hideActionArea();
    chatForm.show(goal, chats.at(-1)?.soloWork?.modelId ?? null);
    if (hasJustAnswered) chatForm.focus();
  } else {
    chatForm.hide();
    showActionArea(goal, {
      workSection,
      lastSessionModelId: sessions.at(-1)?.soloWork?.modelId ?? null,
      members: listMembers(teamInfo, goal?.project ?? ''),
      projectNames: listProjectNames(),
      knownFolders: listKnownFolders(),
      findChat: (chatId) => chats.find(({ id }) => id === chatId),
      openGoal,
      showChosenProject: showEverything,
    });
  }
  showTalk(goal);
  const startProject = workSection === 'session' ? sessions.at(-1)?.project : readChosenProject();
  const openProjectName = goal?.project ?? (startProject || 'New project');
  showTeam(listMembers(teamInfo, openProjectName), goal);
  followWorkSection(workSection);
  if (!isOfficeOpen()) return;
  showOffice({
    teamInfo,
    projects: groupByProject(agentWork),
    chats: [...chats, ...deletedChats],
    openGoal: goal,
    openProjectName,
    startIdea,
  });
}
