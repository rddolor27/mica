import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import {
  type AgentCounts,
  findRoleId,
  nameAgent,
  nameRole,
  ONE_OF_EACH,
} from '../shared/agents.ts';
import type { AttachedFile } from '../shared/attachedFiles.ts';
import type {
  Answer,
  ApprovalSubject,
  EventDataByType,
  HarnessEvent,
  RoleId,
  RunEndReason,
  SourceChat,
  TaskDocument,
  TaskDoer,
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
  isChat,
  type OpenRun,
  type SoloWork,
} from '../shared/goalView.ts';
import { findFileChange, findUndoProblem } from '../shared/fileUndo.ts';
import { CHAT_PROJECT, MAX_PROJECT_NAME_LENGTH, WEB_PROJECT } from '../shared/projects.ts';
import type { SpendingLimits } from '../shared/settings.ts';
import { readChosenSkillName } from '../shared/skills.ts';
import {
  countAgentsNeeded,
  findUndecidedTask,
  findWorkTask,
  isAuthor,
  isTaskFailure,
} from '../shared/work.ts';
import {
  continueRun,
  endRun,
  STOPPED_BY_OWNER,
  type AgentRun,
  type RunOutcome,
  type RunProblem,
  type RunRecord,
} from './agentLoop.ts';
import type { AppKeeper, UsableTool } from './apps/appKeeper.ts';
import { createAppTools } from './apps/appTools.ts';
import { findLimitProblem } from './cost.ts';
import { MAX_DOCUMENT_CHARACTERS } from './documentTool.ts';
import { copyChat } from './chatCopy.ts';
import type { EventLog, FileText } from './eventLog.ts';
import type { FileInbox, WaitingFile } from './fileInbox.ts';
import { readFolderNotes } from './folderWork/folderNotes.ts';
import { createFolderTools } from './folderWork/folderTools.ts';
import { undoChange } from './folderWork/undoChange.ts';
import { findWorkFolder, refuse, type Refusal } from './folderWork/workFolder.ts';
import type { LiveAnswers } from './liveAnswers.ts';
import { doesOneJobAtATime, type ChosenModel, type ModelChooser } from './modelChooser.ts';
import { buildTaskMessage } from './taskMessage.ts';
import { tellOwnerInChat } from './soloWork/tellOwner.ts';
import type { LoadedRole, Team } from './team.ts';
import type { RunEvent, Tool } from './toolParts.ts';
import { createTools } from './tools.ts';
import { canSearchWeb } from './webSearch.ts';
import type { Skill, SkillShelf } from './skills/skillShelf.ts';
import { createUseSkill, type RunSkills } from './skills/skillTool.ts';
import type { WebBrowser } from './webWork/webBrowser.ts';
import { chooseNextStep, knowsApps, TOOL_NAMES, type RunStep } from './workSteps.ts';

const CALL_ENDINGS: HarnessEvent['type'][] = [
  'model.responded',
  'model.failed',
  'search.answered',
  'search.failed',
  'run.ended',
];

const MISSING_MODEL_TEXT = 'This model is not in the list anymore. Choose another one.';
const MISSING_CHAT_TEXT = 'This chat is not there anymore.';
const STILL_ANSWERING_TEXT = 'The model is still answering. Press Stop first.';
const STILL_WORKING_TEXT = 'The agent is still working. Press Stop first.';

export type CommandResult = { ok: true } | { ok: false; message: string };

export type TaskChoice = { planTaskId: string; doer: TaskDoer };

export type WebWork = { browser: WebBrowser; tools: Tool[] };

type FinishedRun = { runId: string; outcome: RunOutcome };

export class RequirementsFlow {
  readonly #log: EventLog;
  readonly #fileInbox: FileInbox;
  readonly #team: Team;
  readonly #modelChooser: ModelChooser;
  readonly #readLimits: () => SpendingLimits;
  readonly #searchInstructions: string;
  readonly #webWork: WebWork;
  readonly #liveAnswers: LiveAnswers;
  readonly #skillShelf: SkillShelf;
  readonly #appKeeper: AppKeeper;
  readonly #goals = new Map<string, GoalView>();
  readonly #stopControls = new Map<string, AbortController>();

  constructor(
    log: EventLog,
    fileInbox: FileInbox,
    team: Team,
    modelChooser: ModelChooser,
    readLimits: () => SpendingLimits,
    searchInstructions: string,
    webWork: WebWork,
    liveAnswers: LiveAnswers,
    skillShelf: SkillShelf,
    appKeeper: AppKeeper,
  ) {
    this.#log = log;
    this.#fileInbox = fileInbox;
    this.#team = team;
    this.#modelChooser = modelChooser;
    this.#readLimits = readLimits;
    this.#searchInstructions = searchInstructions;
    this.#webWork = webWork;
    this.#liveAnswers = liveAnswers;
    this.#skillShelf = skillShelf;
    this.#appKeeper = appKeeper;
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
      this.#endOpenRuns(goal.id, 'interrupted', message);
      this.#pauseGoal(goal.id, 'interrupted', message);
    }
  }

  isTeamWorking(): boolean {
    return [...this.#goals.values()].some(({ stage }) => stage === 'working');
  }

  createGoal(
    text: string,
    project: string,
    fileIds: string[],
  ): { ok: true; goalId: string } | Refusal {
    const found = this.#fileInbox.findFiles(fileIds, []);
    if (!found.ok) return found;
    return this.#startTeamGoal({ text, project }, found.files);
  }

  createGoalFromChat(
    chatId: string,
    text: string,
    project: string,
    fileIds: string[],
  ): { ok: true; goalId: string } | Refusal {
    const chat = this.#findChat(chatId);
    if (!chat) return refuse(MISSING_CHAT_TEXT);
    if (chat.stage === 'working') return refuse(STILL_ANSWERING_TEXT);
    const found = this.#fileInbox.findFiles(fileIds, chat.files);
    if (!found.ok) return found;
    const chatFiles = this.#log.readFiles(chat.files.map(({ id }) => id));
    const files = [...chatFiles.map(copyFile), ...found.files];
    return this.#startTeamGoal({ text, project, fromChat: copyChat(chat) }, files);
  }

  #startTeamGoal(
    data: { text: string; project: string; fromChat?: SourceChat },
    files: WaitingFile[],
  ): { ok: true; goalId: string } {
    const goalId = randomUUID();
    this.#recordOwnerWords(
      goalId,
      { type: 'goal.created', data: { ...data, files: listNames(files) } },
      files,
    );
    this.#letTeamWork(goalId);
    return { ok: true, goalId };
  }

  startFolderWork(
    text: string,
    typedFolder: string,
    modelId: string,
  ): { ok: true; goalId: string } | Refusal {
    const found = findWorkFolder(typedFolder);
    if (!found.ok) return found;
    const { folder } = found;
    const project = basename(folder).slice(0, MAX_PROJECT_NAME_LENGTH);
    return this.#startSession({ text, project, folder, sessionModelId: modelId });
  }

  startWebWork(text: string, modelId: string): { ok: true; goalId: string } | Refusal {
    const problem = this.#webWork.browser.findStartProblem();
    if (problem !== null) return refuse(problem);
    return this.#startSession({
      text,
      project: WEB_PROJECT,
      isOnWeb: true,
      sessionModelId: modelId,
    });
  }

  #startSession(
    data: EventDataByType['goal.created'] & { sessionModelId: string },
  ): { ok: true; goalId: string } | Refusal {
    if (!this.#modelChooser.hasModel(data.sessionModelId)) return refuse(MISSING_MODEL_TEXT);
    const goalId = randomUUID();
    this.#recordOwnerStep(goalId, { type: 'goal.created', data });
    this.#letTeamWork(goalId);
    return { ok: true, goalId };
  }

  startChat(
    text: string,
    modelId: string,
    fileIds: string[],
  ): { ok: true; goalId: string } | Refusal {
    if (!this.#modelChooser.hasModel(modelId)) return refuse(MISSING_MODEL_TEXT);
    const found = this.#fileInbox.findFiles(fileIds, []);
    if (!found.ok) return found;
    const goalId = randomUUID();
    const files = listNames(found.files);
    this.#recordOwnerWords(
      goalId,
      {
        type: 'goal.created',
        data: { text, project: CHAT_PROJECT, chatModelId: modelId, files },
      },
      found.files,
    );
    this.#letTeamWork(goalId);
    return { ok: true, goalId };
  }

  chooseModel(goalId: string, modelId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.isDeleted) return reject(MISSING_CHAT_TEXT);
    if (!goal?.soloWork) return reject('Choose the models of the team in Settings.');
    if (!isWaitingForMessage(goal)) {
      return reject(isChat(goal) ? STILL_ANSWERING_TEXT : STILL_WORKING_TEXT);
    }
    if (!this.#modelChooser.hasModel(modelId)) return reject(MISSING_MODEL_TEXT);
    this.#recordOwnerStep(goalId, { type: 'chatModel.chosen', data: { modelId } });
    return { ok: true };
  }

  renameChat(goalId: string, typedTitle: string): CommandResult {
    if (!this.#findChat(goalId)) return reject(MISSING_CHAT_TEXT);
    const title = typedTitle.trim();
    if (title === '') return reject('Give the chat a name.');
    this.#recordOwnerStep(goalId, { type: 'chat.renamed', data: { title } });
    return { ok: true };
  }

  deleteChat(goalId: string): CommandResult {
    const chat = this.#findChat(goalId);
    if (!chat) return reject(MISSING_CHAT_TEXT);
    if (this.#stopControls.has(goalId)) return reject(STILL_ANSWERING_TEXT);
    const { soloWork, costByDay, tokenEntries } = chat;
    this.#log.deleteGoal({
      type: 'chat.deleted',
      goalId,
      runId: null,
      roleId: null,
      data: { chatModelId: soloWork?.modelId ?? '', costByDay, tokenEntries },
    });
    return { ok: true };
  }

  sendMessage(goalId: string, text: string, fileIds: string[]): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.isDeleted) return reject(MISSING_CHAT_TEXT);
    if (!goal?.soloWork) return reject('Only an agent that works alone takes messages.');
    if (!isWaitingForMessage(goal)) return reject(STILL_WORKING_TEXT);
    if (fileIds.length > 0 && !isChat(goal)) return reject('Files can only go into a chat.');
    const found = this.#fileInbox.findFiles(fileIds, goal.files);
    if (!found.ok) return found;
    this.#recordOwnerWords(
      goalId,
      { type: 'owner.wrote', data: { text, files: listNames(found.files) } },
      found.files,
    );
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  answerPermission(
    goalId: string,
    callId: string,
    allowed: boolean,
    comment: string,
    covers: { fileChanges: boolean; appTool: boolean },
  ): CommandResult {
    const goal = this.#goals.get(goalId);
    const openRequest = goal?.soloWork?.openRequest;
    if (!goal || openRequest?.callId !== callId) {
      return reject('The agent does not wait for this answer anymore.');
    }
    this.#log.append({
      type: 'permission.answered',
      goalId,
      runId: goal.openRuns[0]?.runId ?? null,
      roleId: null,
      data: {
        callId,
        allowed,
        comment: comment.trim(),
        coversFileChanges:
          allowed && covers.fileChanges && openRequest.action.kind === 'changeFile',
        coversAppTool: allowed && covers.appTool && openRequest.action.kind === 'useApp',
      },
    });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  undoFileChange(goalId: string, changeId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    const change = goal && findFileChange(goal, changeId);
    const folder = goal?.soloWork?.folder;
    if (!goal || !folder || !change) return reject('This work has no such change.');
    const problem = findUndoProblem(goal, change);
    if (problem !== null) return reject(problem);
    const undone = undoChange(folder, change);
    if (!undone.ok) return undone;
    const { path, isNew } = change;
    this.#log.append({
      type: 'file.undone',
      goalId,
      runId: goal.openRuns[0]?.runId ?? null,
      roleId: null,
      data: { changeId, path, isNew },
    });
    return { ok: true };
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
      runId: goal.openRuns[0]?.runId ?? null,
      roleId: null,
      data: { callId, answers: givenAnswers, comment: comment.trim() },
    });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  startPlan(goalId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.stage !== 'approved') return reject('A plan needs approved requirements.');
    this.#recordOwnerStep(goalId, {
      type: 'plan.requested',
      data: { pageVersion: goal.pageVersion },
    });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  startWork(goalId: string, planVersion: number, choices: TaskChoice[]): CommandResult {
    const goal = this.#goals.get(goalId);
    if (goal?.stage !== 'planned' || !goal.plan || goal.planVersion !== planVersion) {
      return reject('The work needs an approved plan.');
    }
    const doers = Object.fromEntries(choices.map(({ planTaskId, doer }) => [planTaskId, doer]));
    const undecidedTask = findUndecidedTask(goal.plan, doers);
    if (undecidedTask) return reject(`Choose who does ${undecidedTask.id}.`);
    if (choices.length !== goal.plan.tasks.length) {
      return reject('Name each task of the plan once, and no other task.');
    }
    const authorIds = this.#team.listAuthorIds(goal.project);
    const stranger = Object.values(doers).find(
      (doer) => isAuthor(doer) && !authorIds.includes(doer),
    );
    if (stranger) return reject('An agent in your choice is not on the team of this project.');
    if (goal.plan.tasks.every(({ id }) => doers[id] === 'nobody')) {
      return reject('Leave at least one task in.');
    }
    const agentCounts = countAgentsNeeded(goal.plan, doers, this.#readMostAtOnce(goal.project));
    this.#recordOwnerStep(goalId, {
      type: 'work.started',
      data: { planVersion, doers, agentCounts },
    });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  findDocument(goalId: string, planTaskId: string): TaskDocument | null {
    const work = this.#goals.get(goalId)?.work ?? [];
    return work.find(({ task }) => task.id === planTaskId)?.document ?? null;
  }

  #readMostAtOnce(project: string): AgentCounts {
    const counts = this.#team
      .listRoles(project)
      .map((role) => [role.id, this.#modelChooser.countMostAtOnce(role)]);
    return { ...ONE_OF_EACH, ...Object.fromEntries(counts) };
  }

  deliverOwnerTask(goalId: string, planTaskId: string, text: string): CommandResult {
    const goal = this.#goals.get(goalId);
    if (!goal?.work || goal.stage !== 'needsOwnerTask' || goal.waitingTaskId !== planTaskId) {
      return reject('This task does not wait for you anymore.');
    }
    const result = text.trim();
    if (result === '') return reject('Write the result, or leave the task out.');
    if (result.length > MAX_DOCUMENT_CHARACTERS) {
      return reject(
        `Your text has ${result.length} characters, and ${MAX_DOCUMENT_CHARACTERS} is the most.`,
      );
    }
    const { task, version } = findWorkTask(goal.work, planTaskId);
    this.#recordOwnerStep(goalId, {
      type: 'document.saved',
      data: {
        planTaskId,
        version: version + 1,
        document: {
          title: task.title,
          summary: 'The owner wrote this.',
          sections: [{ heading: task.result, text: result }],
          openPoints: [],
        },
      },
    });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  leaveTaskOut(goalId: string, planTaskId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    const isWaiting = goal?.stage === 'needsOwnerTask' && goal.waitingTaskId === planTaskId;
    const hasFailed =
      goal?.stage === 'paused' &&
      goal.work?.some(({ task, hasFailed }) => task.id === planTaskId && hasFailed);
    if (!isWaiting && !hasFailed) return reject('This task cannot be left out now.');
    this.#recordOwnerStep(goalId, { type: 'task.leftOut', data: { planTaskId } });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  answerApproval(
    goalId: string,
    subject: ApprovalSubject,
    version: number,
    approved: boolean,
    comment: string,
    chosenTaskId?: string,
  ): CommandResult {
    const goal = this.#goals.get(goalId);
    const openApproval = goal ? findOpenApproval(goal) : null;
    const isOtherDocument = openApproval?.planTaskId && openApproval.planTaskId !== chosenTaskId;
    if (
      openApproval?.subject !== subject ||
      openApproval.version !== version ||
      isOtherDocument
    ) {
      return reject('This version is not waiting for your approval anymore.');
    }
    if (!approved && comment.trim() === '') return reject('Say what should change.');
    const isResultCorrection = subject === 'result' && !approved;
    const planTaskId = isResultCorrection ? chosenTaskId : openApproval.planTaskId;
    const isWrittenByTeam = goal?.work?.some(
      ({ task, doer }) => task.id === planTaskId && isAuthor(doer),
    );
    if (isResultCorrection && !isWrittenByTeam) {
      return reject('Choose the document that should change.');
    }
    this.#recordOwnerStep(goalId, {
      type: 'approval.answered',
      data: { subject, version, approved, comment: comment.trim(), planTaskId },
    });
    if (!approved || subject === 'document') this.#letTeamWork(goalId);
    return { ok: true };
  }

  stopGoal(goalId: string): CommandResult {
    const stopControl = this.#stopControls.get(goalId);
    if (stopControl) {
      stopControl.abort();
      return { ok: true };
    }
    const stage = this.#goals.get(goalId)?.stage;
    if (stage !== 'needsAnswers' && stage !== 'needsPermission' && stage !== 'working') {
      return reject('Nothing is running.');
    }
    const { reason, message } = STOPPED_BY_OWNER;
    this.#endOpenRuns(goalId, reason, message);
    this.#pauseGoal(goalId, reason, message);
    return { ok: true };
  }

  resumeGoal(goalId: string): CommandResult {
    if (this.#goals.get(goalId)?.stage !== 'paused') return reject('This work is not paused.');
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  withdrawCorrection(goalId: string): CommandResult {
    const goal = this.#goals.get(goalId);
    const comment = goal?.stage === 'paused' ? findOpenCorrection(goal) : null;
    if (!comment) return reject('There is no change to take back.');
    this.#recordOwnerStep(goalId, { type: 'correction.withdrawn', data: { comment } });
    this.#letTeamWork(goalId);
    return { ok: true };
  }

  #letTeamWork(goalId: string): void {
    const stopControl = new AbortController();
    this.#stopControls.set(goalId, stopControl);
    this.#workUntilOwnerIsNeeded(goalId, stopControl)
      .catch((error: unknown) => this.#recordAppError(goalId, error))
      .catch((error: unknown) => console.error('This error could not be saved:', error))
      .finally(() => this.#stopControls.delete(goalId));
  }

  async #workUntilOwnerIsNeeded(goalId: string, stopControl: AbortController): Promise<void> {
    const workingAgents = new Map<string, Promise<FinishedRun>>();
    const startAgent = (run: AgentRun) =>
      workingAgents.set(run.runId, this.#carryOutRun(run, stopControl.signal));
    let problem: RunProblem | null = null;
    try {
      for (const openRun of this.#readGoal(goalId).openRuns) {
        startAgent(this.#reopenRun(goalId, openRun));
      }
      while (true) {
        if (stopControl.signal.aborted) problem ??= STOPPED_BY_OWNER;
        problem ??= this.#giveOutTasks(goalId, startAgent);
        if (workingAgents.size === 0) break;
        const { runId, outcome } = await Promise.race(workingAgents.values());
        workingAgents.delete(runId);
        if (outcome.status === 'ended' && outcome.reason !== 'completed') problem ??= outcome;
      }
    } catch (error) {
      stopControl.abort();
      await Promise.allSettled(workingAgents.values());
      throw error;
    }
    if (problem) this.#pauseGoal(goalId, problem.reason, problem.message);
  }

  async #carryOutRun(run: AgentRun, stopSignal: AbortSignal): Promise<FinishedRun> {
    const { runId, planTaskId } = run;
    const outcome = await continueRun(run, stopSignal).catch((error: unknown) => {
      console.error(error);
      return endRun(run, 'appError', describeAppError(error));
    });
    const isAboutTask = planTaskId && outcome.status === 'ended' && isTaskFailure(outcome.reason);
    return {
      runId,
      outcome: isAboutTask ? { ...outcome, message: `${planTaskId}: ${outcome.message}` } : outcome,
    };
  }

  #giveOutTasks(goalId: string, startAgent: (run: AgentRun) => void): RunProblem | null {
    while (true) {
      const goal = this.#readGoal(goalId);
      const step = chooseNextStep(goal);
      if (step.kind === 'wait') return null;
      if (step.kind === 'askApproval') {
        const { subject, version, planTaskId } = step;
        this.#recordOrchestratorStep(goalId, {
          type: 'approval.requested',
          data: { subject, version, planTaskId },
        });
        return null;
      }
      if (step.kind === 'askOwnerTask') {
        const { planTaskId } = step;
        this.#recordOrchestratorStep(goalId, { type: 'ownerTask.requested', data: { planTaskId } });
        return null;
      }
      const roleId = findRoleId(step.agentId);
      const role = this.#findRole(goal, roleId);
      if (!role) {
        return {
          reason: 'modelError',
          message: `${step.planTaskId} is for ${nameRole(roleId)}, and that agent is not on the team of this project anymore. Create it again in Settings, then press Continue.`,
        };
      }
      const modelId = goal.soloWork?.modelId;
      const chosen = modelId
        ? this.#modelChooser.findModelIfListed(modelId)
        : this.#modelChooser.findRoleModel(role);
      if (!chosen) {
        return {
          reason: 'modelError',
          message: modelId
            ? MISSING_MODEL_TEXT
            : `${role.title} has no model. Choose one in Settings.`,
        };
      }
      startAgent(this.#assignTask(goal, step, role, chosen));
    }
  }

  #isComputerBusy(): boolean {
    return [...this.#goals.values()]
      .flatMap(({ openRuns }) => openRuns)
      .some(
        ({ openCall, modelId }) =>
          openCall && doesOneJobAtATime(this.#modelChooser.findModel(modelId)),
      );
  }

  #assignTask(
    goal: GoalView,
    { taskKind, agentId, planTaskId }: RunStep,
    role: LoadedRole,
    chosen: ChosenModel,
  ): AgentRun {
    const runId = randomUUID();
    this.#recordOrchestratorStep(goal.id, {
      type: 'task.assigned',
      data: { toRoleId: role.id, toAgentId: agentId, taskKind, planTaskId },
    });
    const openRun: OpenRun = {
      runId,
      roleId: role.id,
      agentId,
      taskKind,
      planTaskId: planTaskId ?? null,
      modelId: chosen.model.id,
      openCall: null,
    };
    const skills = this.#findSkills(goal, taskKind);
    const appTools = this.#findAppTools(goal, taskKind);
    const run = this.#createRun(goal, openRun, role, chosen, skills, appTools);
    const folder = goal.soloWork?.folder;
    const folderNotes = folder ? readFolderNotes(folder) : null;
    this.#log.append({
      type: 'run.started',
      goalId: goal.id,
      runId,
      roleId: role.id,
      data: {
        taskKind,
        taskMessage: buildTaskMessage(
          goal,
          taskKind,
          run.role.maxTurns,
          this.#team.listRoles(goal.project),
          openRun.planTaskId,
          folderNotes,
          skills,
          appTools,
        ),
        toolNames: run.tools.map(({ name }) => name),
        modelId: chosen.model.id,
        instructionsHash: role.instructionsHash,
        agentId,
        planTaskId,
        fileIds: taskKind === 'plan' ? [] : goal.files.map(({ id }) => id),
      },
    });
    if (folderNotes) {
      const { path, isCut, problem } = folderNotes;
      this.#log.append({
        type: 'folder.notesRead',
        goalId: goal.id,
        runId,
        roleId: role.id,
        data: { path, isCut, problem },
      });
    }
    const newNames = listChosenSkillNames(goal.soloWork?.unansweredWords ?? []);
    for (const { name } of skills.chosen.filter((skill) => newNames.includes(skill.name))) {
      this.#log.append({
        type: 'skill.opened',
        goalId: goal.id,
        runId,
        roleId: role.id,
        data: { name, openedBy: 'owner', fileName: null },
      });
    }
    return run;
  }

  #findSkills({ soloWork, conversation }: GoalView, taskKind: TaskKind): RunSkills {
    const canOpenSkills = TOOL_NAMES[taskKind].includes('use_skill');
    if (!soloWork && !canOpenSkills) return { chosen: [], offered: [] };
    const ownerTexts = conversation.flatMap((item) => (item.kind === 'ownerText' ? item.text : []));
    const chosenNames = soloWork ? listChosenSkillNames(ownerTexts) : [];
    const skills = this.#skillShelf.listSkills(soloWork?.folder ?? null);
    const isChosen = ({ name }: Skill) => chosenNames.includes(name);
    return {
      chosen: skills.filter(isChosen),
      offered: canOpenSkills
        ? skills.filter((skill) => !isChosen(skill) && !skill.startsOnlyByOwner)
        : [],
    };
  }

  #findAppTools({ soloWork }: GoalView, taskKind: TaskKind): UsableTool[] {
    return knowsApps(taskKind)
      ? this.#appKeeper.listUsableTools(soloWork?.folder ?? null, soloWork !== null)
      : [];
  }

  #findRole({ soloWork, project }: GoalView, roleId: RoleId): LoadedRole | null {
    return soloWork
      ? this.#team.readSoloRole(soloWork.taskKind)
      : this.#team.findRole(roleId, project);
  }

  #reopenRun(goalId: string, openRun: OpenRun): AgentRun {
    const goal = this.#readGoal(goalId);
    const role = this.#findRole(goal, openRun.roleId);
    if (!role) throw new Error(`The team has no ${openRun.roleId}`);
    return this.#createRun(
      goal,
      openRun,
      role,
      this.#modelChooser.findModel(openRun.modelId),
      this.#findSkills(goal, openRun.taskKind),
      this.#findAppTools(goal, openRun.taskKind),
    );
  }

  #createRun(
    { id: goalId, project, soloWork }: GoalView,
    openRun: OpenRun,
    role: LoadedRole,
    chosen: ChosenModel,
    skills: RunSkills,
    appTools: UsableTool[],
  ): AgentRun {
    const usableSkills = [...skills.chosen, ...skills.offered];
    const toolNames = TOOL_NAMES[openRun.taskKind];
    const canSearch = role.maxWebSearches > 0 && canSearchWeb(chosen);
    const isInChat = openRun.taskKind === 'answerInChat';
    const hasApps = appTools.length > 0;
    return {
      ...this.#createRunRecord(goalId, openRun),
      ...(soloWork && { agentName: chosen.model.label }),
      ...chosen,
      role: hasApps ? { ...role, maxTurns: role.maxTurnsWithApps ?? role.maxTurns } : role,
      tools: createTools(
        this.#team.listAuthorIds(project),
        [
          ...(usableSkills.length > 0
            ? [createUseSkill(usableSkills, openRun.taskKind === 'workInFolder')]
            : []),
          ...(hasApps ? createAppTools(this.#appKeeper, soloWork !== null) : []),
          ...(isInChat && hasApps ? [tellOwnerInChat] : []),
          ...(soloWork ? this.#createSoloTools(soloWork) : []),
        ],
      ).filter(
        ({ name }) => toolNames.includes(name) && (name !== 'search_web' || canSearch),
      ),
      searchInstructions: this.#searchInstructions,
      planTaskId: openRun.planTaskId,
      acceptsPlainAnswer: soloWork !== null,
      showAnswerSoFar: isInChat ? (text) => this.#liveAnswers.show(goalId, text) : null,
      readGoal: () => this.#readGoal(goalId),
      findLimitProblem: (maxCostUsd) =>
        findLimitProblem(
          maxCostUsd,
          this.#readLimits(),
          findGoalSpending(this.#readGoal(goalId)),
          addUpDaySpending([...this.#goals.values()], findLocalDay(new Date())),
        ),
      isComputerBusy: () => doesOneJobAtATime(chosen) && this.#isComputerBusy(),
      waitForFinishedCall: (signal) => this.#waitForFinishedCall(signal),
    };
  }

  #createSoloTools({ taskKind, folder }: SoloWork): Tool[] {
    if (folder !== null) return createFolderTools(folder);
    return taskKind === 'workOnWeb' ? this.#webWork.tools : [];
  }

  #waitForFinishedCall(signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const stopWaiting = () => {
        unsubscribe();
        signal.removeEventListener('abort', stopWaiting);
        resolve();
      };
      const unsubscribe = this.#log.subscribe(({ type }) => {
        if (CALL_ENDINGS.includes(type)) stopWaiting();
      });
      signal.addEventListener('abort', stopWaiting);
    });
  }

  #createRunRecord(goalId: string, { runId, roleId, agentId }: OpenRun): RunRecord {
    return {
      goalId,
      runId,
      roleId,
      agentName: nameAgent(agentId),
      log: this.#log,
    };
  }

  #endOpenRuns(goalId: string, reason: RunEndReason, message: string): void {
    for (const openRun of this.#readGoal(goalId).openRuns) {
      endRun(this.#createRunRecord(goalId, openRun), reason, message);
    }
  }

  #recordOwnerStep(goalId: string, event: RunEvent): void {
    this.#log.append({ ...event, goalId, runId: null, roleId: null });
  }

  #recordOwnerWords(goalId: string, event: RunEvent, files: WaitingFile[]): void {
    this.#log.append({ ...event, goalId, runId: null, roleId: null }, files);
    this.#fileInbox.forgetFiles(files);
  }

  #recordOrchestratorStep(goalId: string, event: RunEvent): void {
    this.#log.append({ ...event, goalId, runId: null, roleId: 'orchestrator' });
  }

  #findChat(goalId: string): GoalView | undefined {
    const goal = this.#goals.get(goalId);
    return goal && isChat(goal) && !goal.isDeleted ? goal : undefined;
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
    console.error(error);
    const message = describeAppError(error);
    this.#endOpenRuns(goalId, 'appError', message);
    this.#pauseGoal(goalId, 'appError', message);
  }
}

function listChosenSkillNames(ownerTexts: string[]): string[] {
  return ownerTexts.flatMap((text) => readChosenSkillName(text) ?? []);
}

function copyFile({ name, text }: FileText): WaitingFile {
  return { id: randomUUID(), name, text, characterCount: text.length };
}

function listNames(files: WaitingFile[]): AttachedFile[] {
  return files.map(({ id, name, characterCount }) => ({ id, name, characterCount }));
}

function describeAppError(error: unknown): string {
  return `The app had an error: ${error instanceof Error ? error.message : String(error)}`;
}

function isWaitingForMessage({ stage }: GoalView): boolean {
  return stage === 'answered' || stage === 'paused';
}

function reject(message: string): CommandResult {
  return { ok: false, message };
}
