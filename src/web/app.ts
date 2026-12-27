import { type GoalView, separateChats } from '../shared/goalView.ts';
import { groupByProject } from '../shared/projects.ts';
import { listMembersOn } from '../shared/teamInfo.ts';
import { giveChatToTeam, hideActionArea, showActionArea } from './actionArea.ts';
import { createChatForm } from './chat/chatForm.ts';
import { createChatList } from './chat/chatList.ts';
import { followTalkEnd } from './chat/talkEnd.ts';
import { showMainColour } from './colour/mainColour.ts';
import { showConversation } from './conversation.ts';
import { findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showModelNotice } from './modelNotice.ts';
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
import { openNewChat, openWork, readOpenPlace, showSections } from './sections.ts';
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
    hasReadGoals = true;
    showEverything();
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
}, listProjectNames, openGoal);
prepareTalkTabs();
followTalkEnd();
findElement('new-idea').addEventListener('click', () => startIdea(lastOpenProject));
findElement('new-chat').addEventListener('click', startChat);
findElement('make-idea').addEventListener('click', startIdeaFromChat);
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

function startIdeaFromChat(): void {
  const { goal: chat } = readOpenPlace(goals);
  if (!chat) return;
  startIdea(lastOpenProject);
  giveChatToTeam(chat);
}

function startChat(): void {
  openNewChat();
  showEverything();
  chatForm.focus();
}

function listProjectNames(): string[] {
  return groupByProject(separateChats(goals.values()).ideas).map(({ name }) => name);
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
  const { ideas, chats, deletedChats } = separateChats(oldestFirst);
  const projects = groupByProject(ideas);
  const waitingCount = listWaitingGoals(oldestFirst).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica` : 'Mica';
  if (goal && workSection === 'harness') lastOpenProject = goal.project;
  showSections(openPlace);
  showGoalList(projects, goal?.id ?? null);
  chatList.show(chats, goal?.id ?? null);
  showModelNotice(openPlace, teamInfo.usesFakeModel);
  showStatusLine(teamInfo.limits, isUsageOpen ? undefined : goal, oldestFirst);
  findElement('panes').inert = isUsageOpen;
  if (isUsageOpen) usagePage.showWorkOf(oldestFirst, teamInfo.modelLabels);
  else usagePage.hide();
  showTalkHeader(goal, workSection);
  showPagePanel(goal);
  if (workSection === 'chat') {
    hideActionArea();
    const lastOwnChat = chats.findLast(({ isSample }) => !isSample);
    chatForm.show(goal, lastOwnChat?.soloWork?.chatModelId ?? null);
  } else {
    chatForm.hide();
    showActionArea(goal, {
      members: listMembersOn(goal, teamInfo, goal?.project ?? ''),
      projectNames: listProjectNames(),
      knownFolders: listKnownFolders(),
      findChat: (chatId) => chats.find(({ id }) => id === chatId),
      openGoal,
      showChosenProject: showEverything,
    });
  }
  showTalk(goal);
  const openProjectName = goal?.project ?? (readChosenProject() || 'New project');
  showTeam(listMembersOn(goal, teamInfo, openProjectName), goal);
  followWorkSection(workSection);
  if (!isOfficeOpen()) return;
  showOffice({
    teamInfo,
    projects,
    chats: [...chats, ...deletedChats],
    openGoal: goal,
    openProjectName,
    startIdea,
  });
}
