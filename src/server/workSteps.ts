import { type AgentId, listAgentIds } from '../shared/agents.ts';
import type { ApprovalSubject, RoleId, TaskKind } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { findResultVersion, isAuthor, isReady, type WorkTask } from '../shared/work.ts';

const MAX_TIMES_SENT_BACK = 2;

const APP_TOOL_NAMES = ['read_app_tool', 'use_app_tool'];

const TASKS_BEFORE_THE_WORK: TaskKind[] = ['understand', 'write', 'revise', 'plan'];

export const TOOL_NAMES: Record<TaskKind, string[]> = {
  understand: ['search_web', 'share_understanding', 'save_requirements'],
  write: ['search_web', 'save_requirements'],
  fix: ['change_requirements', 'keep_page'],
  revise: ['search_web', 'share_understanding', 'change_requirements'],
  check: ['report_check'],
  plan: ['save_plan'],
  writeDocument: ['use_skill', ...APP_TOOL_NAMES, 'search_web', 'save_document'],
  fixDocument: ['use_skill', ...APP_TOOL_NAMES, 'search_web', 'save_document'],
  checkDocument: ['report_check'],
  workInFolder: [
    'use_skill',
    'list_files',
    'read_file',
    'search_files',
    'change_file',
    'write_file',
    'run_command',
    ...APP_TOOL_NAMES,
    'tell_owner',
  ],
  workOnWeb: [
    'use_skill',
    'open_page',
    'read_page',
    'scroll_page',
    'go_back',
    'press',
    'fill_in',
    ...APP_TOOL_NAMES,
    'tell_owner',
  ],
  answerInChat: [...APP_TOOL_NAMES, 'tell_owner'],
};

export function canUseApps(taskKind: TaskKind): boolean {
  return TOOL_NAMES[taskKind].includes('use_app_tool');
}

export function knowsApps(taskKind: TaskKind): boolean {
  return canUseApps(taskKind) || TASKS_BEFORE_THE_WORK.includes(taskKind);
}

type PageTaskKind = 'understand' | 'write' | 'fix' | 'revise' | 'check' | 'plan';

const PAGE_TASK_ROLES: Record<PageTaskKind, RoleId> = {
  understand: 'business-analyst',
  write: 'business-analyst',
  fix: 'business-analyst',
  revise: 'business-analyst',
  check: 'qa',
  plan: 'orchestrator',
};

export type RunStep = { kind: 'run'; taskKind: TaskKind; agentId: AgentId; planTaskId?: string };

export type NextStep =
  | RunStep
  | { kind: 'wait' }
  | { kind: 'askApproval'; subject: ApprovalSubject; version: number; planTaskId?: string }
  | { kind: 'askOwnerTask'; planTaskId: string };

export function chooseNextStep(goal: GoalView): NextStep {
  if (goal.work) return chooseWorkStep(goal, goal.work);
  if (goal.openRuns.length > 0) return { kind: 'wait' };
  if (goal.soloWork) {
    const { taskKind, unansweredWords } = goal.soloWork;
    return unansweredWords.length > 0
      ? { kind: 'run', taskKind, agentId: 'orchestrator' }
      : { kind: 'wait' };
  }
  const taskKind = goal.isPageApproved ? choosePlanTask(goal) : choosePageTask(goal);
  if (taskKind) return { kind: 'run', taskKind, agentId: PAGE_TASK_ROLES[taskKind] };
  return goal.isPageApproved
    ? { kind: 'askApproval', subject: 'plan', version: goal.planVersion }
    : { kind: 'askApproval', subject: 'requirements', version: goal.pageVersion };
}

function choosePlanTask(goal: GoalView): PageTaskKind | null {
  return goal.plan && !goal.openPlanCorrection ? null : 'plan';
}

function choosePageTask(goal: GoalView): PageTaskKind | null {
  if (!goal.page) return goal.isUnderstood ? 'write' : 'understand';
  if (goal.openCorrection) return 'revise';
  if (goal.check?.version !== goal.pageVersion) return 'check';
  const canSendBack = !goal.isCheckDisputed && goal.failedCheckCount <= MAX_TIMES_SENT_BACK;
  return goal.check.findings.length > 0 && canSendBack ? 'fix' : null;
}

function chooseWorkStep(goal: GoalView, work: WorkTask[]): NextStep {
  const readyTasks = work.filter(
    (workTask) =>
      isReady(workTask, work) &&
      !goal.openRuns.some(({ planTaskId }) => planTaskId === workTask.task.id),
  );
  for (const workTask of readyTasks) {
    const { doer, authorId } = workTask;
    const taskKind = chooseDocumentTask(workTask);
    if (!taskKind || !isAuthor(doer)) continue;
    const agentId = findFreeAgent(goal, taskKind === 'checkDocument' ? 'qa' : doer, authorId);
    if (agentId) {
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
  const { document, openCorrection, findings, failedCheckCount } = workTask;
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
  const freeIds = listAgentIds(roleId, goal.agentCounts[roleId] ?? 0).filter(
    (id) => !goal.openRuns.some(({ agentId }) => agentId === id),
  );
  return freeIds.find((id) => id === preferredId) ?? freeIds[0] ?? null;
}
