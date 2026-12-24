import type { GoalView } from '../../shared/goalView.ts';
import type { SpendingLimits } from '../../shared/settings.ts';
import { countOf, findElement } from '../dom.ts';
import { countAgentsAtWork, describeWaiting, listWaitingGoals } from '../stages.ts';
import { showSpending } from './spending.ts';

export function showStatusLine(
  limits: SpendingLimits,
  openGoal: GoalView | undefined,
  goals: GoalView[],
): void {
  showTeamNews(goals);
  showOwnerCall(goals);
  findElement('model-calls').textContent = openGoal
    ? countOf(openGoal.modelCallCount, 'model call')
    : '';
  showSpending(limits, openGoal, goals);
}

function showTeamNews(goals: GoalView[]): void {
  const agentCount = countAgentsAtWork(goals);
  const news = findElement('team-news');
  news.dataset.urgency = agentCount > 0 ? 'working' : 'quiet';
  news.textContent =
    agentCount > 0 ? `${countOf(agentCount, 'agent')} at work` : 'No agent is working';
}

function showOwnerCall(goals: GoalView[]): void {
  const waiting = listWaitingGoals(goals);
  const call = findElement<HTMLAnchorElement>('owner-call');
  call.hidden = waiting.length === 0;
  call.href = `#${waiting[0]?.id ?? ''}`;
  call.textContent = describeWaiting(waiting.length);
}
