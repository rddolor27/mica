import { randomUUID } from 'node:crypto';
import type {
  Answer,
  ApprovalSubject,
  RoleId,
  RunEndReason,
  TaskKind,
} from '../shared/events.ts';
import {
  addUpDaySpending,
  applyEvent,
  findGoalSpending,
  findLocalDay,
  findOpenApproval,
  findOpenCorrection,
  type GoalView,
} from '../shared/goalView.ts';
import type { SpendingLimits } from '../shared/settings.ts';
import { continueRun, endRun, type AgentRun, type RunRecord } from './agentLoop.ts';
import { findLimitProblem } from './cost.ts';
import type { EventLog } from './eventLog.ts';
import type { ChosenModel, ModelChooser } from './modelChooser.ts';
import { buildTaskMessage } from './taskMessage.ts';
import type { LoadedRole } from './team.ts';
import { tools } from './tools.ts';
import { canSearchWeb } from './webSearch.ts';

const MAX_TIMES_SENT_BACK = 2;

type Task = { roleId: RoleId; toolNames: string[] };

const TASKS: Record<TaskKind, Task> = {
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
};

export type CommandResult = { ok: true } | { ok: false; message: string };

export class RequirementsFlow {
  readonly #log: EventLog;
  readonly #team: Map<RoleId, LoadedRole>;
  readonly #modelChooser: ModelChooser;
  readonly #readLimits: () => SpendingLimits;
  readonly #searchInstructions: string;
  readonly #goals = new Map<string, GoalView>();
  readonly #stopControls = new Map<string, AbortController>();

  constructor(
    log: EventLog,
    team: Map<RoleId, LoadedRole>,
    modelChooser: ModelChooser,
    readLimits: () => SpendingLimits,
    searchInstructions: string,
  ) {
    this.#log = log;
    this.#team = team;
    this.#modelChooser = modelChooser;
    this.#readLimits = readLimits;
    this.#searchInstructions = searchInstructions;
    log.subscribe((event) => {
      this.#goals.set(event.goalId, applyEvent(this.#goals.get(event.goalId), event));
    });
  }

  loadSavedGoals(): void {
    for (const event of this.#log.readAfter(0)) {
      this.#goals.set(event.goalId, applyEvent(this.#goals.get(event.goalId), event));
    }
    for (const goal of this.#goals.values()) {
      if (goal.stage !== 'working') continue;
      const message = 'The app was closed while the team was working.';
      if (goal.openRun) endRun(this.#findOpenRunRecord(goal.id), 'interrupted', message);
      this.#pauseGoal(goal.id, 'interrupted', message);
    }
  }

  createGoal(text: string): string {
    const goalId = randomUUID();
    this.#log.append({
      type: 'goal.created',
      goalId,
      runId: null,
      roleId: null,
      data: { text },
    });
    this.#startWork(goalId);
    return goalId;
  }

  answerQuestions(goalId: string, callId: string, answers: Answer[], comment: string): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.pendingQuestions?.callId !== callId) {
      return reject('These questions are not open anymore.');
    }
    const askedQuestions = goal.pendingQuestions.questions.map(({ question }) => question);
    const givenAnswers = askedQuestions.map((question) => ({
      question,
      answer: answers.find((answer) => answer.question === question)?.answer.trim() ?? '',
    }));
    this.#log.append({
      type: 'owner.answered',
      goalId,
      runId: goal.openRun?.runId ?? null,
      roleId: null,
      data: { callId, answers: givenAnswers, comment: comment.trim() },
    });
    this.#startWork(goalId);
    return { ok: true };
  }

  startPlan(goalId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.stage !== 'approved') return reject('A plan needs approved requirements.');
    this.#log.append({
      type: 'plan.requested',
      goalId,
      runId: null,
      roleId: null,
      data: { pageVersion: goal.pageVersion },
    });
    this.#startWork(goalId);
    return { ok: true };
  }

  answerApproval(
    goalId: string,
    subject: ApprovalSubject,
    version: number,
    approved: boolean,
    comment: string,
  ): CommandResult {
    const goal = this.#goals.get(goalId);
    const openApproval = goal ? findOpenApproval(goal) : null;
    if (openApproval?.subject !== subject || openApproval.version !== version) {
      return reject('This version is not waiting for your approval anymore.');
    }
    if (!approved && comment.trim() === '') return reject('Say what should change.');
    this.#log.append({
      type: 'approval.answered',
      goalId,
      runId: null,
      roleId: null,
      data: { subject, version, approved, comment: comment.trim() },
    });
    if (!approved) this.#startWork(goalId);
    return { ok: true };
  }

  stopGoal(goalId: string): CommandResult {
    const stopControl = this.#stopControls.get(goalId);
    if (stopControl) {
      stopControl.abort();
      return { ok: true };
    }
    const goal = this.#goals.get(goalId);
    if (goal?.stage !== 'needsAnswers' && goal?.stage !== 'working') {
      return reject('Nothing is running.');
    }
    const message = 'You stopped the work.';
    if (goal.openRun) endRun(this.#findOpenRunRecord(goalId), 'stoppedByOwner', message);
    this.#pauseGoal(goalId, 'stoppedByOwner', message);
    return { ok: true };
  }

  resumeGoal(goalId: string): CommandResult {
    if (this.#goals.get(goalId)?.stage !== 'paused') return reject('This work is not paused.');
    this.#startWork(goalId);
    return { ok: true };
  }

  withdrawCorrection(goalId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    const comment = goal?.stage === 'paused' ? findOpenCorrection(goal) : null;
    if (!comment) return reject('There is no change to take back.');
    this.#log.append({
      type: 'correction.withdrawn',
      goalId,
      runId: null,
      roleId: null,
      data: { comment },
    });
    this.#startWork(goalId);
    return { ok: true };
  }

  #startWork(goalId: string): void {
    const stopControl = new AbortController();
    this.#stopControls.set(goalId, stopControl);
    this.#workUntilOwnerIsNeeded(goalId, stopControl.signal)
      .catch((error: unknown) => this.#recordAppError(goalId, error))
      .catch((error: unknown) => console.error('This error could not be saved:', error))
      .finally(() => this.#stopControls.delete(goalId));
  }

  async #workUntilOwnerIsNeeded(goalId: string, stopSignal: AbortSignal): Promise<void> {
    while (true) {
      const run = this.#readGoal(goalId).openRun
        ? this.#reopenRun(goalId)
        : this.#assignNextTask(goalId);
      if (!run) return;
      const outcome = await continueRun(run, stopSignal);
      if (outcome.status === 'waitingForOwner') return;
      if (outcome.reason !== 'completed') {
        this.#pauseGoal(goalId, outcome.reason, outcome.message);
        return;
      }
    }
  }

  #assignNextTask(goalId: string): AgentRun | null {
    const goal = this.#readGoal(goalId);
    const taskKind = chooseNextTask(goal);
    if (!taskKind) {
      this.#log.append({
        type: 'approval.requested',
        goalId,
        runId: null,
        roleId: 'orchestrator',
        data: goal.isPageApproved
          ? { subject: 'plan', version: goal.planVersion }
          : { subject: 'requirements', version: goal.pageVersion },
      });
      return null;
    }
    const { roleId } = TASKS[taskKind];
    const role = this.#findRole(roleId);
    const chosen = this.#modelChooser.findRoleModel(role);
    if (!chosen) {
      this.#pauseGoal(goalId, 'modelError', `${role.title} has no model. Choose one in Settings.`);
      return null;
    }
    this.#log.append({
      type: 'task.assigned',
      goalId,
      runId: null,
      roleId: 'orchestrator',
      data: { toRoleId: roleId, taskKind },
    });
    const run = this.#createRun({ goalId, runId: randomUUID(), role, log: this.#log }, taskKind, chosen);
    this.#log.append({
      type: 'run.started',
      goalId,
      runId: run.runId,
      roleId,
      data: {
        taskKind,
        taskMessage: buildTaskMessage(goal, taskKind, role.maxTurns, [...this.#team.values()]),
        toolNames: run.tools.map(({ name }) => name),
        modelId: chosen.model.id,
        instructionsHash: role.instructionsHash,
      },
    });
    return run;
  }

  #reopenRun(goalId: string): AgentRun {
    const { taskKind, modelId } = this.#readOpenRun(goalId);
    return this.#createRun(
      this.#findOpenRunRecord(goalId),
      taskKind,
      this.#modelChooser.findModel(modelId),
    );
  }

  #createRun(record: RunRecord, taskKind: TaskKind, chosen: ChosenModel): AgentRun {
    const { toolNames } = TASKS[taskKind];
    const canSearch = record.role.maxWebSearches > 0 && canSearchWeb(chosen);
    return {
      ...record,
      ...chosen,
      tools: tools.filter(
        ({ name }) => toolNames.includes(name) && (name !== 'search_web' || canSearch),
      ),
      searchInstructions: this.#searchInstructions,
      readGoal: () => this.#readGoal(record.goalId),
      findLimitProblem: (maxCostUsd) =>
        findLimitProblem(
          maxCostUsd,
          this.#readLimits(),
          findGoalSpending(this.#readGoal(record.goalId)),
          addUpDaySpending([...this.#goals.values()], findLocalDay(new Date())),
        ),
    };
  }

  #findOpenRunRecord(goalId: string): RunRecord {
    const { runId, roleId } = this.#readOpenRun(goalId);
    return { goalId, runId, role: this.#findRole(roleId), log: this.#log };
  }

  #readOpenRun(goalId: string): NonNullable<GoalView['openRun']> {
    const { openRun } = this.#readGoal(goalId);
    if (!openRun) throw new Error(`Goal ${goalId} has no open run`);
    return openRun;
  }

  #findRole(roleId: RoleId): LoadedRole {
    const role = this.#team.get(roleId);
    if (!role) throw new Error(`The team has no ${roleId}`);
    return role;
  }

  #readGoal(goalId: string): GoalView {
    const goal = this.#goals.get(goalId);
    if (!goal) throw new Error(`There is no goal ${goalId}`);
    return goal;
  }

  #pauseGoal(goalId: string, reason: RunEndReason, message: string): void {
    this.#log.append({
      type: 'goal.paused',
      goalId,
      runId: null,
      roleId: null,
      data: { reason, message },
    });
  }

  #recordAppError(goalId: string, error: unknown): void {
    const message = `The app had an error: ${error instanceof Error ? error.message : String(error)}`;
    console.error(error);
    if (this.#readGoal(goalId).openRun) {
      endRun(this.#findOpenRunRecord(goalId), 'appError', message);
    }
    this.#pauseGoal(goalId, 'appError', message);
  }
}

function chooseNextTask(goal: GoalView): TaskKind | null {
  if (goal.isPageApproved) return goal.plan && !goal.openPlanCorrection ? null : 'plan';
  if (!goal.page) return goal.isUnderstood ? 'write' : 'understand';
  if (goal.openCorrection) return 'revise';
  if (goal.check?.version !== goal.pageVersion) return 'check';
  const canSendBack = !goal.isCheckDisputed && goal.failedCheckCount <= MAX_TIMES_SENT_BACK;
  return goal.check.findings.length > 0 && canSendBack ? 'fix' : null;
}

function reject(message: string): CommandResult {
  return { ok: false, message };
}
