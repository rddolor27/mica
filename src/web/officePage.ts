import { separateChats } from '../shared/goalView.ts';
import { groupByProject } from '../shared/projects.ts';
import { showMainColour } from './colour/mainColour.ts';
import { findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showOffice } from './office/office.ts';
import { fetchTeamInfo } from './requests.ts';
import { describeWaiting, listWaitingGoals, type Urgency } from './stages.ts';

type News = { urgency: Urgency; text: string };

let teamInfo = await fetchTeamInfo();
showMainColour(teamInfo.mainColour);
let isConnected = true;
let openGoalId = '';
const { goals } = followGoals({ showGoals: showPage, showConnection });

window.addEventListener('hashchange', showPage);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && isConnected) refreshTeamInfo();
});

async function refreshTeamInfo(): Promise<void> {
  teamInfo = await fetchTeamInfo();
  showMainColour(teamInfo.mainColour);
  showPage();
}

function showConnection(isConnectedNow: boolean): void {
  if (isConnectedNow === isConnected) return;
  isConnected = isConnectedNow;
  showNews();
  if (isConnected) refreshTeamInfo();
}

function showPage(): void {
  const { ideas, chats, deletedChats } = separateChats(goals.values());
  const findIdea = (goalId: string) => ideas.find(({ id }) => id === goalId);
  const chosenGoal = findIdea(location.hash.slice(1));
  const openGoal = chosenGoal ?? findIdea(openGoalId) ?? ideas.at(-1);
  openGoalId = openGoal?.id ?? '';
  const waitingCount = listWaitingGoals(ideas).length;
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica office` : 'Mica office';
  showNews();
  findElement('office').hidden = !teamInfo.showsOffice;
  if (!teamInfo.showsOffice) return;
  showOffice({
    teamInfo,
    projects: groupByProject(ideas),
    chats: [...chats, ...deletedChats],
    openGoal,
    openProjectName: openGoal?.project ?? 'New project',
    startsInBuilding: chosenGoal !== undefined,
  });
}

function showNews(): void {
  const { urgency, text } = findNews();
  findElement('office-news').dataset.urgency = urgency;
  const newsText = findElement('office-news-text');
  if (newsText.textContent !== text) newsText.textContent = text;
}

function findNews(): News {
  if (!isConnected) {
    return {
      urgency: 'problem',
      text: 'Mica is closed. Open it again, and this page goes on by itself.',
    };
  }
  if (!teamInfo.showsOffice) {
    return {
      urgency: 'quiet',
      text: 'The office is off. Turn it on in the Settings of Mica, then come back here.',
    };
  }
  const { ideas } = separateChats(goals.values());
  if (ideas.length === 0) {
    return { urgency: 'quiet', text: 'There are no ideas yet. Start one in Mica.' };
  }
  const waitingGoals = listWaitingGoals(ideas);
  if (waitingGoals.length > 0) {
    return {
      urgency: 'needsOwner',
      text: `${describeWaiting(waitingGoals)}. Answer or continue in Mica.`,
    };
  }
  return { urgency: 'quiet', text: 'Here you can only watch. You work with your team in Mica.' };
}
