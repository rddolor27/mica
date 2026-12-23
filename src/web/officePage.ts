import { groupByProject } from '../shared/projects.ts';
import { countOf, findElement } from './dom.ts';
import { followGoals } from './goalFeed.ts';
import { showOffice } from './office/office.ts';
import { fetchTeamInfo } from './requests.ts';
import { countWaitingGoals, type Urgency } from './stages.ts';

type News = { urgency: Urgency; text: string };

let teamInfo = await fetchTeamInfo();
let isConnected = true;
let openGoalId = '';
const goals = followGoals({ showGoals: showPage, showConnection });

window.addEventListener('hashchange', showPage);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && isConnected) refreshTeamInfo();
});

async function refreshTeamInfo(): Promise<void> {
  teamInfo = await fetchTeamInfo();
  showPage();
}

function showConnection(isConnectedNow: boolean): void {
  if (isConnectedNow === isConnected) return;
  isConnected = isConnectedNow;
  showNews();
  if (isConnected) refreshTeamInfo();
}

function showPage(): void {
  const oldestFirst = [...goals.values()];
  const chosenGoal = goals.get(location.hash.slice(1));
  const openGoal = chosenGoal ?? goals.get(openGoalId) ?? oldestFirst.at(-1);
  openGoalId = openGoal?.id ?? '';
  const waitingCount = countWaitingGoals(oldestFirst);
  document.title = waitingCount > 0 ? `(${waitingCount}) Mica office` : 'Mica office';
  showNews();
  showOffice({
    teamInfo,
    projects: groupByProject(oldestFirst),
    openGoal,
    openProjectName: openGoal?.project ?? 'New project',
    startsWithAllBuildings: openGoal !== undefined && !chosenGoal,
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
  if (goals.size === 0) {
    return { urgency: 'quiet', text: 'There are no ideas yet. Start one in Mica.' };
  }
  const waitingCount = countWaitingGoals(goals.values());
  if (waitingCount > 0) {
    const verb = waitingCount === 1 ? 'needs' : 'need';
    return {
      urgency: 'needsOwner',
      text: `${countOf(waitingCount, 'idea')} ${verb} you. Answer or continue in Mica.`,
    };
  }
  return { urgency: 'quiet', text: 'Here you can only watch. You work with your team in Mica.' };
}
