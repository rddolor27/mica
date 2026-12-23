import { type AgentId, listAgentIds } from '../shared/agents.ts';
import type { ApprovalSubject, RoleId, TaskKind } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { findResultVersion, isReady, type WorkTask } from '../shared/work.ts';

const MAX_TIMES_SENT_BACK = 2;

type TaskSetup = { roleId: RoleId; toolNames: string[] };

export const TASK_SETUPS: Record<TaskKind, TaskSetup> = {
  understand: {
    roleId: 'business-analyst',
    toolNames: ['search_web', 'share_understanding', 'save_requirements'],
  },
  write: { roleId: 'business-analyst', toolNames: ['search_web', 'save_requirements'] },
  fix: { roleId: 'business-analyst', toolNames: ['change_requirements', 'keep_page'] },
  revise: {
    roleId: 'business-analyst',
    toolNames: ['search_web', 'share_understanding', 'change_requirements'],
  },
  check: { roleId: 'qa', toolNames: ['report_check'] },
  plan: { roleId: 'orchestrator', toolNames: ['save_plan'] },
  writeDocument: { roleId: 'writer', toolNames: ['save_document'] },
  fixDocument: { roleId: 'writer', toolNames: ['save_document'] },
  checkDocument: { roleId: 'qa', toolNames: ['report_check'] },
};

export type RunStep = { kind: 'run'; taskKind: TaskKind; agentId: AgentId; planTaskId?: string };

export type NextStep =
  | RunStep
  | { kind: 'wait' }
  | { kind: 'askApproval'; subject: ApprovalSubject; version: number; planTaskId?: string }
  | { kind: 'askOwnerTask'; planTaskId: string };

export function chooseNextStep(
  goal: GoalView,
  canStartNow: (roleId: RoleId) => boolean,
): NextStep {
  if (goal.work) return chooseWorkStep(goal, goal.work, canStartNow);
  if (goal.openRuns.length > 0) return { kind: 'wait' };
  const taskKind = goal.isPageApproved ? choosePlanTask(goal) : choosePageTask(goal);
  if (taskKind) return { kind: 'run', taskKind, agentId: TASK_SETUPS[taskKind].roleId };
  return goal.isPageApproved
    ? { kind: 'askApproval', subject: 'plan', version: goal.planVersion }
    : { kind: 'askApproval', subject: 'requirements', version: goal.pageVersion };
}

function choosePlanTask(goal: GoalView): TaskKind | null {
  return goal.plan && !goal.openPlanCorrection ? null : 'plan';
}

function choosePageTask(goal: GoalView): TaskKind | null {
  if (!goal.page) return goal.isUnderstood ? 'write' : 'understand';
  if (goal.openCorrection) return 'revise';
  if (goal.check?.version !== goal.pageVersion) return 'check';
  const canSendBack = !goal.isCheckDisputed && goal.failedCheckCount <= MAX_TIMES_SENT_BACK;
  return goal.check.findings.length > 0 && canSendBack ? 'fix' : null;
}

function chooseWorkStep(
  goal: GoalView,
  work: WorkTask[],
  canStartNow: (roleId: RoleId) => boolean,
): NextStep {
  const readyTasks = work.filter(
    (workTask) =>
      isReady(workTask, work) &&
      !goal.openRuns.some(({ planTaskId }) => planTaskId === workTask.task.id),
  );
  for (const workTask of readyTasks) {
    const taskKind = chooseDocumentTask(workTask);
    if (!taskKind) continue;
    const { roleId } = TASK_SETUPS[taskKind];
    const agentId = findFreeAgent(goal, roleId, workTask.authorId);
    if (agentId && canStartNow(roleId)) {
      return { kind: 'run', taskKind, agentId, planTaskId: workTask.task.id };
    }
  }
  if (goal.openRuns.length > 0) return { kind: 'wait' };
  const [taskForOwner] = readyTasks;
  return taskForOwner
    ? askOwnerAbout(taskForOwner)
    : { kind: 'askApproval', subject: 'result', version: findResultVersion(work) };
}

function chooseDocumentTask(workTask: WorkTask): TaskKind | null {
  const { doer, document, openCorrection, findings, failedCheckCount } = workTask;
  if (doer !== 'writer') return null;
  if (!document) return 'writeDocument';
  if (openCorrection !== null) return 'fixDocument';
  if (!findings) return 'checkDocument';
  return failedCheckCount <= MAX_TIMES_SENT_BACK ? 'fixDocument' : null;
}

function askOwnerAbout({ task, doer, version }: WorkTask): NextStep {
  return doer === 'owner'
    ? { kind: 'askOwnerTask', planTaskId: task.id }
    : { kind: 'askApproval', subject: 'document', version, planTaskId: task.id };
}

function findFreeAgent(
  goal: GoalView,
  roleId: RoleId,
  preferredId: AgentId | null,
): AgentId | null {
  const freeIds = listAgentIds(roleId, goal.agentCounts[roleId]).filter(
    (id) => !goal.openRuns.some(({ agentId }) => agentId === id),
  );
  return freeIds.find((id) => id === preferredId) ?? freeIds[0] ?? null;
}
