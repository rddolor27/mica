import { type AgentCounts, type AgentId, ONE_OF_EACH } from './agents.ts';
import type { AppUse } from './apps.ts';
import type {
  AuthorId,
  Finding,
  Plan,
  PlanTask,
  RunEndReason,
  TaskDocument,
  TaskDoer,
  WebFinding,
} from './events.ts';

const AUTHORS_FOR_EACH_QA = 2;

const REASONS_WITHOUT_TASK_FAILURE: RunEndReason[] = [
  'completed',
  'stoppedByOwner',
  'interrupted',
  'goalBudget',
  'dayBudget',
];

export type WorkTask = {
  task: PlanTask;
  doer: TaskDoer;
  document: TaskDocument | null;
  version: number;
  authorId: AgentId | null;
  webFindings: WebFinding[];
  appUses: AppUse[];
  findings: Finding[] | null;
  failedCheckCount: number;
  isAccepted: boolean;
  openCorrection: string | null;
  ownerWords: string[];
  hasFailed: boolean;
};

export function createWork(plan: Plan, doers: Record<string, TaskDoer>): WorkTask[] {
  return plan.tasks.map((task) => ({
    task,
    doer: doers[task.id] ?? 'nobody',
    document: null,
    version: 0,
    authorId: null,
    webFindings: [],
    appUses: [],
    findings: null,
    failedCheckCount: 0,
    isAccepted: false,
    openCorrection: null,
    ownerWords: [],
    hasFailed: false,
  }));
}

export function findUndecidedTask(plan: Plan, doers: Record<string, TaskDoer>): PlanTask | null {
  return plan.tasks.find(({ id }) => !doers[id]) ?? null;
}

export function countAgentsNeeded(
  plan: Plan,
  doers: Record<string, TaskDoer>,
  most: AgentCounts,
): AgentCounts {
  const joining = new Set(Object.values(doers).filter(isAuthor));
  const authorCounts = [...joining].map((author): [AuthorId, number] => [
    author,
    Math.min(most[author] ?? 1, countSideBySide(plan, doers, author)),
  ]);
  const authorCount = authorCounts.reduce((total, [, count]) => total + count, 0);
  return {
    ...ONE_OF_EACH,
    writer: 0,
    ...Object.fromEntries(authorCounts),
    qa: Math.min(most.qa, Math.ceil(authorCount / AUTHORS_FOR_EACH_QA)),
  };
}

export function isAuthor(doer: TaskDoer): doer is AuthorId {
  return doer !== 'owner' && doer !== 'nobody';
}

export function findWorkTask(work: WorkTask[], planTaskId: string | null): WorkTask {
  const found = work.find(({ task }) => task.id === planTaskId);
  if (!found) throw new Error(`The work has no task ${planTaskId}`);
  return found;
}

export function isFinished(workTask: WorkTask): boolean {
  const { doer, document, openCorrection, isAccepted, findings } = workTask;
  if (doer === 'nobody') return true;
  if (!document || openCorrection !== null) return false;
  return doer === 'owner' || isAccepted || findings?.length === 0;
}

export function isReady(workTask: WorkTask, work: WorkTask[]): boolean {
  return (
    !isFinished(workTask) &&
    workTask.task.waitsFor.every((id) => isFinished(findWorkTask(work, id)))
  );
}

export function isTaskFailure(reason: RunEndReason): boolean {
  return !REASONS_WITHOUT_TASK_FAILURE.includes(reason);
}

export function findResultVersion(work: WorkTask[]): number {
  return work.reduce((total, { version }) => total + version, 0);
}

export function recordDocument(
  workTask: WorkTask,
  version: number,
  document: TaskDocument,
  authorId: AgentId | null,
): WorkTask {
  return {
    ...workTask,
    document,
    version,
    authorId,
    findings: null,
    failedCheckCount: workTask.openCorrection === null ? workTask.failedCheckCount : 0,
    isAccepted: false,
    openCorrection: null,
  };
}

export function recordCheck(workTask: WorkTask, findings: Finding[]): WorkTask {
  const failedCheckCount = findings.length > 0 ? workTask.failedCheckCount + 1 : 0;
  return { ...workTask, findings, failedCheckCount };
}

export function changeWorkTask(
  work: WorkTask[] | null,
  planTaskId: string | null | undefined,
  change: (workTask: WorkTask) => WorkTask,
): WorkTask[] | null {
  return (
    work?.map((workTask) => (workTask.task.id === planTaskId ? change(workTask) : workTask)) ?? null
  );
}

function countSideBySide(
  plan: Plan,
  doers: Record<string, TaskDoer>,
  author: AuthorId,
): number {
  const steps = new Map<string, number>();
  for (const { id, waitsFor } of plan.tasks) {
    const stepsBefore = waitsFor.map((earlierId) => steps.get(earlierId) ?? 0);
    const ownStep = doers[id] === 'nobody' ? 0 : 1;
    steps.set(id, Math.max(0, ...stepsBefore) + ownStep);
  }
  const authorSteps = plan.tasks
    .filter(({ id }) => doers[id] === author)
    .map(({ id }) => steps.get(id));
  return Math.max(
    0,
    ...authorSteps.map((step) => authorSteps.filter((other) => other === step).length),
  );
}
