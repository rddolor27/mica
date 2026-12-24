import { findLocalDay, type GoalView } from '../../shared/goalView.ts';
import type { SpendingLimits } from '../../shared/settings.ts';
import {
  addUpTokens,
  countAllTokens,
  formatTokens,
  listTokenRecords,
} from '../../shared/tokenUsage.ts';
import { countOf, findElement } from '../dom.ts';
import { countAgentsAtWork, describeWaiting, listWaitingGoals } from '../stages.ts';
import { showSpending } from './spending.ts';

const REFRESH_INTERVAL_MS = 60_000;

let showAgain = (): void => {};
setInterval(() => showAgain(), REFRESH_INTERVAL_MS);

export function showStatusLine(
  limits: SpendingLimits,
  openGoal: GoalView | undefined,
  goals: GoalView[],
): void {
  showAgain = () => showStatusLine(limits, openGoal, goals);
  showTeamNews(goals);
  showOwnerCall(goals);
  findElement('model-calls').textContent = openGoal
    ? countOf(openGoal.modelCallCount, 'model call')
    : '';
  showSpending(limits, openGoal, goals);
  showTodayTokens(goals);
}

function showTeamNews(goals: GoalView[]): void {
  const agentCount = countAgentsAtWork(goals);
  const news = findElement('team-news');
  news.dataset.urgency = agentCount > 0 ? 'working' : 'quiet';
  news.textContent =
    agentCount > 0 ? `${countOf(agentCount, 'agent')} at work` : 'No agent is working';
}

function showTodayTokens(goals: GoalView[]): void {
  const today = findLocalDay(new Date());
  const todayCount = addUpTokens(listTokenRecords(goals).filter(({ day }) => day === today));
  findElement('today-tokens').textContent =
    `${formatTokens(countAllTokens(todayCount))} tokens today`;
}

function showOwnerCall(goals: GoalView[]): void {
  const waiting = listWaitingGoals(goals);
  const call = findElement<HTMLAnchorElement>('owner-call');
  call.hidden = waiting.length === 0;
  call.href = `#${waiting[0]?.id ?? ''}`;
  call.textContent = describeWaiting(waiting.length);
}
