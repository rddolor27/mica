import type { Activity } from '../shared/agentStates.ts';
import {
  hasStoppedByItself,
  isAtSpendingLimit,
  needsOwner,
  readAgentState,
  separatePrompts,
  type GoalView,
  type Stage,
} from '../shared/goalView.ts';
import { countOf } from './dom.ts';

const STAGE_LABELS: Record<Stage, string> = {
  working: 'Working',
  needsAnswers: 'Needs your answers',
  needsApproval: 'Needs your approval',
  approved: 'Requirements approved',
  needsPlanApproval: 'Needs your approval',
  planned: 'Plan approved',
  needsOwnerTask: 'Needs you for a task',
  needsDocumentApproval: 'Needs your decision',
  needsResultApproval: 'Needs your approval',
  finished: 'Finished',
  needsPermission: 'Needs your yes or no',
  answered: 'Answered you',
  paused: 'Paused',
};

const WORKING_ACTIVITIES: Activity[] = ['reading', 'searching', 'thinking', 'writing', 'checking'];

export type Urgency = 'needsOwner' | 'problem' | 'working' | 'quiet';

export function describeStage(goal: GoalView): string {
  if (isAtSpendingLimit(goal)) return 'At a spending limit';
  return hasStoppedByItself(goal) ? 'Had a problem' : STAGE_LABELS[goal.stage];
}

export function findUrgency(goal: GoalView): Urgency {
  if (needsOwner(goal)) return 'needsOwner';
  if (hasStoppedByItself(goal)) return 'problem';
  return goal.stage === 'working' ? 'working' : 'quiet';
}

export function findActivityUrgency(activity: Activity): Urgency {
  if (activity === 'needsOwner' || activity === 'problem') return activity;
  return WORKING_ACTIVITIES.includes(activity) ? 'working' : 'quiet';
}

export function countAgentsAtWork(goals: GoalView[]): number {
  const activities = goals.flatMap((goal) =>
    goal.openRuns.map(({ agentId }) => readAgentState(goal, agentId).activity),
  );
  return activities.filter((activity) => findActivityUrgency(activity) === 'working').length;
}

export function describeWorkers(goals: GoalView[]): string {
  const { ideas, prompts } = separatePrompts(goals);
  return joinCounts([
    [countAgentsAtWork(ideas), 'agent'],
    [countAgentsAtWork(prompts), 'prompt'],
  ]);
}

export function listByUrgency(goals: GoalView[], loudestFirst: Urgency[]): GoalView[] {
  return loudestFirst.flatMap((urgency) => goals.filter((goal) => findUrgency(goal) === urgency));
}

export function listWaitingGoals(goals: GoalView[]): GoalView[] {
  return listByUrgency(goals, ['needsOwner', 'problem']);
}

export function describeWaiting(waitingGoals: GoalView[]): string {
  const { ideas, prompts } = separatePrompts(waitingGoals);
  const names = joinCounts([
    [ideas.length, 'idea'],
    [prompts.length, 'prompt'],
  ]);
  return `${names} ${waitingGoals.length === 1 ? 'needs' : 'need'} you`;
}

function joinCounts(counts: [number, string][]): string {
  return counts
    .filter(([count]) => count > 0)
    .map(([count, noun]) => countOf(count, noun))
    .join(' and ');
}
