import { randomUUID } from 'node:crypto';
import type { Answer, RoleId, RunEndReason, TaskKind } from '../shared/events.ts';
import { applyEvent, type GoalView } from '../shared/goalView.ts';
import { continueRun, endRun, type AgentRun } from './agentLoop.ts';
import type { EventLog } from './eventLog.ts';
import type { ModelProvider } from './model.ts';
import { buildTaskMessage } from './taskMessage.ts';
import type { LoadedRole } from './team.ts';
import { tools } from './tools.ts';

const MAX_TIMES_SENT_BACK = 2;

type Task = { roleId: RoleId; toolNames: string[] };

const TASKS: Record<TaskKind, Task> = {
  understand: {
    roleId: 'business-analyst',
    toolNames: ['share_understanding', 'save_requirements'],
  },
  write: { roleId: 'business-analyst', toolNames: ['save_requirements'] },
  fix: { roleId: 'business-analyst', toolNames: ['change_requirements', 'keep_page'] },
  revise: {
    roleId: 'business-analyst',
    toolNames: ['share_understanding', 'change_requirements'],
  },
  check: { roleId: 'qa', toolNames: ['report_check'] },
};

export type CommandResult = { ok: true } | { ok: false; message: string };

export class RequirementsFlow {
  readonly #log: EventLog;
  readonly #team: Map<RoleId, LoadedRole>;
  readonly #providers: Map<string, ModelProvider>;
  readonly #goals = new Map<string, GoalView>();
  readonly #stopControls = new Map<string, AbortController>();

  constructor(log: EventLog, team: Map<RoleId, LoadedRole>, providers: Map<string, ModelProvider>) {
    this.#log = log;
    this.#team = team;
    this.#providers = providers;
    for (const role of team.values()) this.#findProvider(role);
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
      if (goal.openRun) endRun(this.#reopenRun(goal.id), 'interrupted', message);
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

  answerApproval(
    goalId: string,
    version: number,
    approved: boolean,
    comment: string,
  ): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.stage !== 'needsApproval' || goal.pageVersion !== version) {
      return reject('This version is not waiting for your approval anymore.');
    }
    if (!approved && comment.trim() === '') return reject('Say what should change.');
    this.#log.append({
      type: 'approval.answered',
      goalId,
      runId: null,
      roleId: null,
      data: { version, approved, comment: comment.trim() },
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
    if (this.#goals.get(goalId)?.stage !== 'needsAnswers') return reject('Nothing is running.');
    const message = 'You stopped the work.';
    endRun(this.#reopenRun(goalId), 'stoppedByOwner', message);
    this.#pauseGoal(goalId, 'stoppedByOwner', message);
    return { ok: true };
  }

  resumeGoal(goalId: string): CommandResult {
    if (this.#goals.get(goalId)?.stage !== 'paused') return reject('This work is not paused.');
    this.#startWork(goalId);
    return { ok: true };
  }

  #startWork(goalId: string): void {
    const stopControl = new AbortController();
    this.#stopControls.set(goalId, stopControl);
    this.#workUntilOwnerIsNeeded(goalId, stopControl.signal)
      .catch((error: unknown) => this.#recordAppError(goalId, error))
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
        data: { version: goal.pageVersion },
      });
      return null;
    }
    const { roleId } = TASKS[taskKind];
    this.#log.append({
      type: 'task.assigned',
      goalId,
      runId: null,
      roleId: 'orchestrator',
      data: { toRoleId: roleId, taskKind },
    });
    const run = this.#createRun(goalId, randomUUID(), taskKind);
    this.#log.append({
      type: 'run.started',
      goalId,
      runId: run.runId,
      roleId,
      data: {
        taskKind,
        taskMessage: buildTaskMessage(goal, taskKind, run.role.maxTurns),
        toolNames: run.tools.map(({ name }) => name),
        modelId: run.role.modelId,
        instructionsHash: run.role.instructionsHash,
      },
    });
    return run;
  }

  #reopenRun(goalId: string): AgentRun {
    const { openRun } = this.#readGoal(goalId);
    if (!openRun) throw new Error(`Goal ${goalId} has no open run`);
    return this.#createRun(goalId, openRun.runId, openRun.taskKind);
  }

  #createRun(goalId: string, runId: string, taskKind: TaskKind): AgentRun {
    const { roleId, toolNames } = TASKS[taskKind];
    const role = this.#team.get(roleId);
    if (!role) throw new Error(`The team has no ${roleId}`);
    return {
      runId,
      goalId,
      role,
      provider: this.#findProvider(role),
      tools: tools.filter((tool) => toolNames.includes(tool.name)),
      log: this.#log,
      readGoal: () => this.#readGoal(goalId),
    };
  }

  #findProvider(role: LoadedRole): ModelProvider {
    const provider = this.#providers.get(role.provider);
    if (!provider) throw new Error(`${role.title} uses an unknown provider: ${role.provider}`);
    return provider;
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
    if (this.#readGoal(goalId).openRun) endRun(this.#reopenRun(goalId), 'appError', message);
    this.#pauseGoal(goalId, 'appError', message);
  }
}

function chooseNextTask(goal: GoalView): TaskKind | null {
  if (!goal.page) return goal.isUnderstood ? 'write' : 'understand';
  if (goal.openCorrection) return 'revise';
  if (goal.check?.version !== goal.pageVersion) return 'check';
  const canSendBack = !goal.isCheckDisputed && goal.failedCheckCount <= MAX_TIMES_SENT_BACK;
  return goal.check.findings.length > 0 && canSendBack ? 'fix' : null;
}

function reject(message: string): CommandResult {
  return { ok: false, message };
}
