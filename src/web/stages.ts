import {
  hasStoppedByItself,
  isAtSpendingLimit,
  needsOwner,
  type GoalView,
  type Stage,
} from '../shared/goalView.ts';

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
  paused: 'Paused',
};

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

export function countWaitingGoals(goals: Iterable<GoalView>): number {
  return [...goals].filter((goal) => ['needsOwner', 'problem'].includes(findUrgency(goal))).length;
}
