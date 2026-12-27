import {
  type AgentCounts,
  type AgentId,
  listAgentIds,
  listAuthors,
  nameAgent,
  nameAgentInSentence,
  ONE_OF_EACH,
} from './agents.ts';
import {
  type AgentState,
  describeAction,
  describeFailedRun,
  describeFinishedRun,
  describeModelWait,
  describeToolUse,
  RESTING,
} from './agentStates.ts';
import { type AppUse, nameAppTool } from './apps.ts';
import type { AttachedFile } from './attachedFiles.ts';
import type {
  Answer,
  ApprovalSubject,
  AskedAction,
  Cost,
  EventDataByType,
  Finding,
  FinishedCommand,
  FolderLook,
  HarnessEvent,
  NotesReading,
  PageLook,
  Plan,
  Question,
  RequirementsPage,
  RoleId,
  RunEndReason,
  SavedFileChange,
  SoloTaskKind,
  SourceChat,
  TaskKind,
  Understanding,
  Usage,
  WebAction,
  WebFinding,
} from './events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from './events.ts';
import { findPageChanges, type PageChanges } from './pageChanges.ts';
import { CHAT_PROJECT, FIRST_PROJECT } from './projects.ts';
import type { SkillUse } from './skills.ts';
import { addTokenEntry, countAnswer, type TokenEntry } from './tokenUsage.ts';
import { readWebsite } from './webAddress.ts';
import {
  changeWorkTask,
  createWork,
  findResultVersion,
  findWorkTask,
  isTaskFailure,
  recordCheck,
  recordDocument,
  type WorkTask,
} from './work.ts';

export type ConversationItem =
  | { kind: 'ownerText'; text: string; files: AttachedFile[]; fromChat?: SourceChat }
  | { kind: 'understanding'; understanding: Understanding }
  | { kind: 'ownerAnswers'; answers: Answer[]; comment: string }
  | {
      kind: 'webSearched';
      searcherId: AgentId;
      finding: WebFinding;
      problem: string | null;
    }
  | { kind: 'webSearchFailed'; searcherId: AgentId; question: string; message: string }
  | { kind: 'pageSaved'; version: number; requirementCount: number; changes: PageChanges | null }
  | { kind: 'pageChecked'; version: number; findings: Finding[] }
  | { kind: 'pageKept'; reason: string }
  | { kind: 'planRequested' }
  | { kind: 'planSaved'; version: number; taskCount: number }
  | { kind: 'approved'; subject: ApprovalSubject; version: number; planTaskId: string | null }
  | { kind: 'workStarted'; agentCounts: AgentCounts }
  | {
      kind: 'documentSaved';
      planTaskId: string;
      version: number;
      title: string;
      authorId: AgentId | null;
    }
  | {
      kind: 'documentChecked';
      planTaskId: string;
      version: number;
      findings: Finding[];
      checkerId: AgentId;
    }
  | { kind: 'taskLeftOut'; planTaskId: string; title: string }
  | { kind: 'correctionWithdrawn'; comment: string }
  | ({ kind: 'skillOpened'; agentId: AgentId | null } & SkillUse)
  | ({ kind: 'appUsed'; agentId: AgentId | null } & AppUse)
  | ({ kind: 'notesRead' } & NotesReading)
  | ({ kind: 'folderLooked' } & FolderLook)
  | ({ kind: 'webPageRead' } & PageLook)
  | { kind: 'webActionAllowed'; action: WebAction }
  | { kind: 'actionRefused'; action: AskedAction; comment: string }
  | { kind: 'commandAllowed'; command: string }
  | ({ kind: 'fileChanged'; changeId: string; isUndone: boolean } & SavedFileChange)
  | { kind: 'changeUndone'; path: string; isNew: boolean }
  | ({ kind: 'commandFinished' } & FinishedCommand)
  | { kind: 'ownerTold'; text: string; modelId: string | null }
  | { kind: 'answerCutOff'; text: string; modelId: string | null }
  | { kind: 'paused'; reason: RunEndReason; message: string };

export type Stage =
  | 'working'
  | 'needsAnswers'
  | 'needsApproval'
  | 'approved'
  | 'needsPlanApproval'
  | 'planned'
  | 'needsOwnerTask'
  | 'needsDocumentApproval'
  | 'needsResultApproval'
  | 'finished'
  | 'needsPermission'
  | 'answered'
  | 'paused';

export type OpenRun = {
  runId: string;
  roleId: RoleId;
  agentId: AgentId;
  taskKind: TaskKind;
  planTaskId: string | null;
  modelId: string;
  openCall: { day: string; hour: number; maxCostUsd: number } | null;
};

export type Spending = Cost & { openCallsMaxCostUsd: number };

export type WorkSection = 'chat' | 'session' | 'team';

export type SoloWork = {
  taskKind: SoloTaskKind;
  folder: string | null;
  modelId: string | null;
  unansweredWords: string[];
  openRequest: { callId: string; action: AskedAction } | null;
  mayChangeFiles: boolean;
  allowedWebsites: string[];
  allowedAppTools: string[];
};

export type GoalView = {
  id: string;
  project: string;
  soloWork: SoloWork | null;
  title: string;
  isDeleted: boolean;
  stage: Stage;
  pauseReason: RunEndReason | null;
  conversation: ConversationItem[];
  ownerWords: string[];
  files: AttachedFile[];
  fromChat: SourceChat | null;
  lastWordsTime: string;
  answers: Answer[];
  webFindings: WebFinding[];
  isUnderstood: boolean;
  pendingQuestions: { callId: string; questions: Question[] } | null;
  openRuns: OpenRun[];
  page: RequirementsPage | null;
  pageVersion: number;
  check: { version: number; findings: Finding[] } | null;
  isCheckDisputed: boolean;
  failedCheckCount: number;
  openCorrection: string | null;
  isPageApproved: boolean;
  plan: Plan | null;
  planVersion: number;
  openPlanCorrection: string | null;
  work: WorkTask[] | null;
  agentCounts: AgentCounts;
  waitingTaskId: string | null;
  agents: Record<AgentId, AgentState>;
  agentsSince: Record<AgentId, string>;
  modelCallCount: number;
  costUsd: number;
  unconfirmedCostUsd: number;
  costByDay: Record<string, Cost>;
  tokenEntries: TokenEntry[];
};

const EVERYONE_RESTS: Record<AgentId, AgentState> = {
  orchestrator: RESTING,
  'business-analyst': RESTING,
  writer: RESTING,
  qa: RESTING,
};

const APPROVAL_STAGES: Record<ApprovalSubject, Stage> = {
  requirements: 'needsApproval',
  plan: 'needsPlanApproval',
  document: 'needsDocumentApproval',
  result: 'needsResultApproval',
};

const APPROVED_STAGES: Record<ApprovalSubject, Stage> = {
  requirements: 'approved',
  plan: 'planned',
  document: 'working',
  result: 'finished',
};

export function applyEvent(goal: GoalView | undefined, event: HarnessEvent): GoalView {
  if (event.type === 'goal.created') {
    return createGoalView(event.goalId, event.data, event.time);
  }
  if (event.type === 'chat.deleted') {
    return createDeletedChatView(event.goalId, event.data, event.time);
  }
  if (!goal) throw new Error(`Event ${event.seq} belongs to a goal that was never created`);
  const changedGoal = applyGoalChange(goal, event);
  return { ...changedGoal, agentsSince: findAgentTimes(goal, changedGoal, event.time) };
}

function applyGoalChange(
  goal: GoalView,
  event: Exclude<HarnessEvent, { type: 'goal.created' | 'chat.deleted' }>,
): GoalView {
  switch (event.type) {
    case 'goal.paused': {
      const { reason, message } = event.data;
      return {
        ...goal,
        stage: 'paused',
        pauseReason: reason,
        pendingQuestions: null,
        soloWork: goal.soloWork && { ...goal.soloWork, openRequest: null },
        agents: { ...goal.agents, orchestrator: endOpenRequest(goal.agents.orchestrator) },
        conversation: [...goal.conversation, { kind: 'paused', reason, message }],
      };
    }

    case 'plan.requested':
      return {
        ...goal,
        stage: 'working',
        conversation: [...goal.conversation, { kind: 'planRequested' }],
      };

    case 'plan.saved': {
      const { version, plan } = event.data;
      return {
        ...goal,
        plan,
        planVersion: version,
        openPlanCorrection: null,
        conversation: [
          ...goal.conversation,
          { kind: 'planSaved', version, taskCount: plan.tasks.length },
        ],
      };
    }

    case 'task.assigned': {
      const { toRoleId, toAgentId = toRoleId, planTaskId = 'the work' } = event.data;
      const working: GoalView = { ...goal, stage: 'working', agents: endProblems(goal) };
      if (toRoleId === 'orchestrator') return working;
      return withAgentState(working, 'orchestrator', {
        activity: 'handingOver',
        detail: `Gave ${planTaskId} to ${nameAgentInSentence(toAgentId)}`,
        handsTo: toAgentId,
      });
    }

    case 'run.started': {
      const { taskKind, modelId, planTaskId = null } = event.data;
      const roleId = event.roleId ?? 'orchestrator';
      const openRun: OpenRun = {
        runId: event.runId ?? '',
        roleId,
        agentId: event.data.agentId ?? roleId,
        taskKind,
        planTaskId,
        modelId,
        openCall: null,
      };
      return {
        ...goal,
        openRuns: [...goal.openRuns, openRun],
        work: changeWorkTask(goal.work, planTaskId, (task) => ({ ...task, hasFailed: false })),
      };
    }

    case 'run.waiting':
      return withRunState(goal, event.runId, () => ({
        activity: 'resting',
        detail: event.data.message,
      }));

    case 'model.requested': {
      const { turn, maxCostUsd = 0 } = event.data;
      return withRunState(
        openModelCall(goal, event.runId, event.time, maxCostUsd),
        event.runId,
        (run) => describeModelWait(run, turn),
      );
    }

    case 'engine.starting':
      return withRunState(goal, event.runId, () => ({
        activity: 'resting',
        detail: `Starting ${event.data.engineLabel}`,
      }));

    case 'engine.started':
      return withRunState(goal, event.runId, (run) => describeModelWait(run, event.data.turn));

    case 'search.requested':
      return openModelCall(goal, event.runId, event.time, event.data.maxCostUsd);

    case 'search.answered': {
      const { finding, problem, usage, costUsd } = event.data;
      const isUsable = !problem && finding.sources.length > 0;
      const searcherId = findSearcherId(goal, event.runId);
      return closeModelCall(
        {
          ...(isUsable ? keepWebFinding(goal, event.runId, finding) : goal),
          modelCallCount: goal.modelCallCount + 1,
          conversation: [
            ...goal.conversation,
            { kind: 'webSearched', searcherId, finding, problem },
          ],
        },
        event.runId,
        { costUsd, unconfirmedCostUsd: 0 },
        usage,
      );
    }

    case 'search.failed': {
      const { question, message, unconfirmedCostUsd } = event.data;
      const searcherId = findSearcherId(goal, event.runId);
      return closeModelCall(
        {
          ...goal,
          conversation: [
            ...goal.conversation,
            { kind: 'webSearchFailed', searcherId, question, message },
          ],
        },
        event.runId,
        { costUsd: 0, unconfirmedCostUsd },
        null,
      );
    }

    case 'model.responded':
      return closeModelCall(
        { ...goal, modelCallCount: goal.modelCallCount + 1 },
        event.runId,
        { costUsd: event.data.costUsd, unconfirmedCostUsd: 0 },
        event.data.usage,
      );

    case 'model.failed': {
      const { unconfirmedCostUsd, answerSoFar: text } = event.data;
      const modelId = findRun(goal, event.runId)?.modelId ?? null;
      return closeModelCall(
        text ? addToConversation(goal, { kind: 'answerCutOff', text, modelId }) : goal,
        event.runId,
        { costUsd: 0, unconfirmedCostUsd },
        null,
      );
    }

    case 'tool.requested':
      return withRunState(goal, event.runId, (run) => describeToolUse(run, event.data.toolName));

    case 'tool.finished':
      return goal;

    case 'understanding.shared': {
      const { callId, understanding } = event.data;
      const shared: GoalView = {
        ...goal,
        conversation: [...goal.conversation, { kind: 'understanding', understanding }],
      };
      if (understanding.questions.length === 0) return { ...shared, isUnderstood: true };
      return withRunState(
        {
          ...shared,
          stage: 'needsAnswers',
          pendingQuestions: { callId, questions: understanding.questions },
        },
        event.runId,
        () => ({ activity: 'needsOwner', detail: 'Needs your answers' }),
      );
    }

    case 'owner.answered': {
      const { answers, comment } = event.data;
      return {
        ...goal,
        stage: 'working',
        isUnderstood: true,
        pendingQuestions: null,
        answers: [...goal.answers, ...answers],
        ownerWords: comment ? [...goal.ownerWords, comment] : goal.ownerWords,
        conversation: [...goal.conversation, { kind: 'ownerAnswers', answers, comment }],
      };
    }

    case 'page.saved': {
      const { page, version } = event.data;
      return {
        ...goal,
        title: page.title,
        page,
        pageVersion: version,
        failedCheckCount: goal.openCorrection === null ? goal.failedCheckCount : 0,
        openCorrection: null,
        isCheckDisputed: false,
        conversation: [
          ...goal.conversation,
          {
            kind: 'pageSaved',
            version,
            requirementCount: page.requirements.length,
            changes: goal.page && findPageChanges(goal.page, page),
          },
        ],
      };
    }

    case 'page.checked': {
      const { version, findings } = event.data;
      return {
        ...goal,
        check: { version, findings },
        failedCheckCount: findings.length > 0 ? goal.failedCheckCount + 1 : 0,
        conversation: [...goal.conversation, { kind: 'pageChecked', version, findings }],
      };
    }

    case 'page.kept':
      return {
        ...goal,
        isCheckDisputed: true,
        conversation: [...goal.conversation, { kind: 'pageKept', reason: event.data.reason }],
      };

    case 'work.started': {
      const { doers, agentCounts } = event.data;
      const agentIds = [...listAuthors(agentCounts), ...listAgentIds('qa', agentCounts.qa)];
      return {
        ...goal,
        stage: 'working',
        work: goal.plan && createWork(goal.plan, doers),
        agentCounts,
        agents: { ...goal.agents, ...Object.fromEntries(agentIds.map((id) => [id, RESTING])) },
        conversation: [...goal.conversation, { kind: 'workStarted', agentCounts }],
      };
    }

    case 'document.saved': {
      const { planTaskId, version, document } = event.data;
      const authorId = findRun(goal, event.runId)?.agentId ?? null;
      return {
        ...goal,
        stage: 'working',
        waitingTaskId: null,
        work: changeWorkTask(goal.work, planTaskId, (task) =>
          recordDocument(task, version, document, authorId),
        ),
        conversation: [
          ...goal.conversation,
          { kind: 'documentSaved', planTaskId, version, title: document.title, authorId },
        ],
      };
    }

    case 'document.checked': {
      const { planTaskId, version, findings } = event.data;
      const checkerId = findRun(goal, event.runId)?.agentId ?? 'qa';
      return {
        ...goal,
        work: changeWorkTask(goal.work, planTaskId, (task) => recordCheck(task, findings)),
        conversation: [
          ...goal.conversation,
          { kind: 'documentChecked', planTaskId, version, findings, checkerId },
        ],
      };
    }

    case 'ownerTask.requested': {
      const { planTaskId } = event.data;
      return withAgentState(
        { ...goal, stage: 'needsOwnerTask', waitingTaskId: planTaskId },
        'orchestrator',
        { activity: 'needsOwner', detail: `Needs you for ${planTaskId}` },
      );
    }

    case 'task.leftOut': {
      const { planTaskId } = event.data;
      const { title } = findWorkTask(goal.work ?? [], planTaskId).task;
      return {
        ...goal,
        stage: 'working',
        waitingTaskId: null,
        agents: endProblems(goal),
        work: changeWorkTask(goal.work, planTaskId, (task) => ({
          ...task,
          doer: 'nobody',
          hasFailed: false,
          openCorrection: null,
        })),
        conversation: [...goal.conversation, { kind: 'taskLeftOut', planTaskId, title }],
      };
    }

    case 'approval.requested': {
      const { subject = 'requirements', planTaskId = null } = event.data;
      return withAgentState(
        { ...goal, stage: APPROVAL_STAGES[subject], waitingTaskId: planTaskId },
        'orchestrator',
        {
          activity: 'needsOwner',
          detail: planTaskId ? `Needs your decision on ${planTaskId}` : 'Needs your approval',
        },
      );
    }

    case 'approval.answered':
      return applyApprovalAnswer(goal, event.data);

    case 'correction.withdrawn': {
      const { comment } = event.data;
      return {
        ...goal,
        stage: 'working',
        ownerWords: goal.openCorrection
          ? goal.ownerWords.toSpliced(goal.ownerWords.lastIndexOf(comment), 1)
          : goal.ownerWords,
        openCorrection: null,
        openPlanCorrection: null,
        work:
          goal.work?.map((task) => ({
            ...task,
            hasFailed: false,
            openCorrection: null,
            ownerWords: task.openCorrection === null ? task.ownerWords : task.ownerWords.slice(0, -1),
          })) ?? null,
        conversation: [...goal.conversation, { kind: 'correctionWithdrawn', comment }],
      };
    }

    case 'app.used': {
      const agentId = findTeamAgentId(goal, event.runId);
      return addToConversation(keepAppUse(goal, event.runId, event.data), {
        kind: 'appUsed',
        agentId,
        ...event.data,
      });
    }

    case 'skill.opened': {
      const { name, openedBy } = event.data;
      const agentId = findTeamAgentId(goal, event.runId);
      const title = openedBy === 'owner' ? dropSkillName(goal.title, name) : goal.title;
      return addToConversation({ ...goal, title }, { kind: 'skillOpened', agentId, ...event.data });
    }

    case 'folder.notesRead':
      return addToConversation(goal, { kind: 'notesRead', ...event.data });

    case 'folder.looked':
      return addToConversation(goal, { kind: 'folderLooked', ...event.data });

    case 'webPage.read':
      return addToConversation(goal, { kind: 'webPageRead', ...event.data });

    case 'permission.requested':
      return withRunState(
        { ...changeSoloWork(goal, { openRequest: event.data }), stage: 'needsPermission' },
        event.runId,
        () => ({ activity: 'needsOwner', detail: 'Needs your yes or no' }),
      );

    case 'permission.answered':
      return applyPermissionAnswer(goal, event.runId, event.data);

    case 'file.changed':
      return addToConversation(goal, {
        kind: 'fileChanged',
        changeId: event.id,
        isUndone: false,
        ...event.data,
      });

    case 'file.undone': {
      const { changeId, path, isNew } = event.data;
      const conversation = goal.conversation.map((item) =>
        item.kind === 'fileChanged' && item.changeId === changeId
          ? { ...item, isUndone: true }
          : item,
      );
      return addToConversation({ ...goal, conversation }, { kind: 'changeUndone', path, isNew });
    }

    case 'command.finished':
      return addToConversation(goal, { kind: 'commandFinished', ...event.data });

    case 'owner.told': {
      const { text, workGoesOn } = event.data;
      const modelId = findRun(goal, event.runId)?.modelId ?? null;
      const told = addToConversation(goal, { kind: 'ownerTold', text, modelId });
      return workGoesOn
        ? told
        : { ...changeSoloWork(told, { unansweredWords: [] }), stage: 'answered' };
    }

    case 'owner.wrote': {
      const { text, files = [] } = event.data;
      const unansweredWords = [...(goal.soloWork?.unansweredWords ?? []), text];
      return {
        ...addToConversation(changeSoloWork(goal, { unansweredWords }), {
          kind: 'ownerText',
          text,
          files,
        }),
        stage: 'working',
        ownerWords: [...goal.ownerWords, text],
        files: [...goal.files, ...files],
        lastWordsTime: event.time,
        agents: endProblems(goal),
      };
    }

    case 'chatModel.chosen':
      return changeSoloWork(goal, { modelId: event.data.modelId });

    case 'chat.renamed':
      return { ...goal, title: event.data.title };

    case 'run.ended': {
      const run = findRun(goal, event.runId);
      return run ? endRun(goal, run, event.data.reason) : goal;
    }
  }
}

export function isChat({ soloWork }: GoalView): boolean {
  return soloWork?.taskKind === 'answerInChat';
}

export function findWorkSection(goal: GoalView): WorkSection {
  if (isChat(goal)) return 'chat';
  return goal.soloWork ? 'session' : 'team';
}

export function separateChats(goals: Iterable<GoalView>): {
  agentWork: GoalView[];
  chats: GoalView[];
  deletedChats: GoalView[];
} {
  const { agentWork = [], chats = [], deletedChats = [] } = Object.groupBy(goals, (goal) => {
    if (goal.isDeleted) return 'deletedChats';
    return isChat(goal) ? 'chats' : 'agentWork';
  });
  return { agentWork, chats, deletedChats };
}

export function separateSessions(agentWork: GoalView[]): {
  ideas: GoalView[];
  sessions: GoalView[];
} {
  const { ideas = [], sessions = [] } = Object.groupBy(agentWork, ({ soloWork }) =>
    soloWork ? 'sessions' : 'ideas',
  );
  return { ideas, sessions };
}

export function nameWorker(goal: GoalView | undefined, agentId: AgentId): string {
  return goal?.soloWork ? 'Agent' : nameAgent(agentId);
}

export function needsOwner(goal: GoalView): boolean {
  return (
    goal.stage === 'needsAnswers' ||
    goal.stage === 'needsOwnerTask' ||
    goal.stage === 'needsPermission' ||
    findOpenApproval(goal) !== null
  );
}

export function hasStoppedByItself({ stage, pauseReason }: GoalView): boolean {
  return stage === 'paused' && pauseReason !== 'stoppedByOwner' && pauseReason !== 'interrupted';
}

export function isAtSpendingLimit({ stage, pauseReason }: GoalView): boolean {
  return stage === 'paused' && (pauseReason === 'goalBudget' || pauseReason === 'dayBudget');
}

export function findOpenApproval(
  goal: GoalView,
): { subject: ApprovalSubject; version: number; planTaskId?: string } | null {
  if (goal.stage === 'needsApproval') return { subject: 'requirements', version: goal.pageVersion };
  if (goal.stage === 'needsPlanApproval') return { subject: 'plan', version: goal.planVersion };
  if (goal.stage === 'needsResultApproval') {
    return { subject: 'result', version: findResultVersion(goal.work ?? []) };
  }
  if (goal.stage === 'needsDocumentApproval') {
    const { task, version } = findWorkTask(goal.work ?? [], goal.waitingTaskId);
    return { subject: 'document', version, planTaskId: task.id };
  }
  return null;
}

export function findOpenCorrection(goal: GoalView): string | null {
  const correctedTask = goal.work?.find(({ openCorrection }) => openCorrection !== null);
  return goal.openCorrection ?? goal.openPlanCorrection ?? correctedTask?.openCorrection ?? null;
}

export function listAgentsOnGoal({ soloWork, work, agentCounts }: GoalView): AgentId[] {
  if (soloWork) return ['orchestrator'];
  if (!work) return ['orchestrator', 'business-analyst', 'qa'];
  return ['orchestrator', ...listAuthors(agentCounts), ...listAgentIds('qa', agentCounts.qa)];
}

export function readAgentState(goal: GoalView | undefined, agentId: AgentId): AgentState {
  return goal?.agents[agentId] ?? RESTING;
}

export function describeChatWait(chat: GoalView): string {
  const [run] = chat.openRuns;
  return run ? readAgentState(chat, run.agentId).detail : 'Thinking';
}

export function collectQuotableWords(goal: GoalView): string[] {
  const chosenAnswers = goal.answers
    .map((answer) => answer.answer)
    .filter((answer) => answer !== '' && answer !== OWNER_LEAVES_IT_TO_ANALYST);
  return [...goal.ownerWords, ...chosenAnswers];
}

export function findLocalDay(time: Date): string {
  return time.toDateString();
}

export function findGoalSpending(goal: GoalView): Spending {
  const { costUsd, unconfirmedCostUsd, openRuns } = goal;
  const openCallsMaxCostUsd = addUp(openRuns.map(({ openCall }) => openCall?.maxCostUsd ?? 0));
  return { costUsd, unconfirmedCostUsd, openCallsMaxCostUsd };
}

export function addUpDaySpending(goals: GoalView[], day: string): Spending {
  const costs = goals.flatMap((goal) => goal.costByDay[day] ?? []);
  const openCalls = goals
    .flatMap(({ openRuns }) => openRuns)
    .flatMap(({ openCall }) => (openCall?.day === day ? openCall : []));
  return {
    costUsd: addUp(costs.map((cost) => cost.costUsd)),
    unconfirmedCostUsd: addUp(costs.map((cost) => cost.unconfirmedCostUsd)),
    openCallsMaxCostUsd: addUp(openCalls.map((call) => call.maxCostUsd)),
  };
}

export function formatUsd(amountUsd: number): string {
  if (amountUsd > 0 && amountUsd < 0.0001) return 'less than $0.0001';
  const amount = amountUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: amountUsd < 0.1 ? 4 : 2,
  });
  return `$${amount}`;
}

function createGoalView(
  id: string,
  created: EventDataByType['goal.created'],
  time: string,
): GoalView {
  const { text, project, files = [], fromChat } = created;
  const chatWords = fromChat?.messages.filter(({ writer }) => writer === 'owner') ?? [];
  return {
    id,
    project: project ?? FIRST_PROJECT,
    soloWork: createSoloWork(created),
    title: shortenToTitle(text || (fromChat?.title ?? '')),
    isDeleted: false,
    stage: 'working',
    pauseReason: null,
    conversation: [{ kind: 'ownerText', text, files, fromChat }],
    ownerWords: [...chatWords.map((message) => message.text), text].filter((words) => words !== ''),
    files,
    fromChat: fromChat ?? null,
    lastWordsTime: time,
    answers: [],
    webFindings: [],
    isUnderstood: false,
    pendingQuestions: null,
    openRuns: [],
    page: null,
    pageVersion: 0,
    check: null,
    isCheckDisputed: false,
    failedCheckCount: 0,
    openCorrection: null,
    isPageApproved: false,
    plan: null,
    planVersion: 0,
    openPlanCorrection: null,
    work: null,
    agentCounts: ONE_OF_EACH,
    waitingTaskId: null,
    agents: EVERYONE_RESTS,
    agentsSince: { orchestrator: time, 'business-analyst': time, writer: time, qa: time },
    modelCallCount: 0,
    costUsd: 0,
    unconfirmedCostUsd: 0,
    costByDay: {},
    tokenEntries: [],
  };
}

function createDeletedChatView(
  id: string,
  { chatModelId, costByDay, tokenEntries }: EventDataByType['chat.deleted'],
  time: string,
): GoalView {
  const created = { text: 'A deleted chat', project: CHAT_PROJECT, chatModelId };
  return {
    ...createGoalView(id, created, time),
    isDeleted: true,
    stage: 'finished',
    conversation: [],
    costByDay,
    tokenEntries: tokenEntries.map((entry) => ({ ...entry, hour: entry.hour ?? null })),
  };
}

function createSoloWork(created: EventDataByType['goal.created']): SoloWork | null {
  const taskKind = findSoloTaskKind(created);
  return (
    taskKind && {
      taskKind,
      folder: created.folder ?? null,
      modelId: created.chatModelId ?? created.sessionModelId ?? null,
      unansweredWords: [created.text],
      openRequest: null,
      mayChangeFiles: false,
      allowedWebsites: [],
      allowedAppTools: [],
    }
  );
}

function findSoloTaskKind({
  folder,
  isOnWeb,
  chatModelId,
}: EventDataByType['goal.created']): SoloTaskKind | null {
  if (chatModelId) return 'answerInChat';
  if (folder) return 'workInFolder';
  return isOnWeb ? 'workOnWeb' : null;
}

function addToConversation(goal: GoalView, item: ConversationItem): GoalView {
  return { ...goal, conversation: [...goal.conversation, item] };
}

function changeSoloWork(goal: GoalView, change: Partial<SoloWork>): GoalView {
  return { ...goal, soloWork: goal.soloWork && { ...goal.soloWork, ...change } };
}

function applyPermissionAnswer(
  goal: GoalView,
  runId: string | null,
  {
    allowed,
    comment,
    coversFileChanges,
    coversAppTool = false,
  }: EventDataByType['permission.answered'],
): GoalView {
  if (!goal.soloWork?.openRequest) return goal;
  const { openRequest, mayChangeFiles, allowedWebsites, allowedAppTools } = goal.soloWork;
  const { action } = openRequest;
  const answered: GoalView = {
    ...changeSoloWork(goal, {
      openRequest: null,
      mayChangeFiles: mayChangeFiles || coversFileChanges,
      allowedWebsites:
        allowed && action.kind === 'openSite'
          ? [...allowedWebsites, readWebsite(action.address)]
          : allowedWebsites,
      allowedAppTools:
        coversAppTool && action.kind === 'useApp'
          ? [...allowedAppTools, nameAppTool(action.appName, action.toolName)]
          : allowedAppTools,
    }),
    stage: 'working',
  };
  if (!allowed) return addToConversation(answered, { kind: 'actionRefused', action, comment });
  return withRunState(noteAllowedAction(answered, action), runId, (run) =>
    describeAction(run, action),
  );
}

function noteAllowedAction(goal: GoalView, action: AskedAction): GoalView {
  switch (action.kind) {
    case 'changeFile':
    case 'useApp':
      return goal;
    case 'runCommand':
      return addToConversation(goal, { kind: 'commandAllowed', command: action.command });
    default:
      return addToConversation(goal, { kind: 'webActionAllowed', action });
  }
}

function findRun(goal: GoalView, runId: string | null): OpenRun | undefined {
  return goal.openRuns.find((run) => run.runId === runId);
}

function findTeamAgentId(goal: GoalView, runId: string | null): AgentId | null {
  return goal.soloWork ? null : (findRun(goal, runId)?.agentId ?? null);
}

function findSearcherId(goal: GoalView, runId: string | null): AgentId {
  return findRun(goal, runId)?.agentId ?? 'business-analyst';
}

function keepAppUse(goal: GoalView, runId: string | null, use: AppUse): GoalView {
  const planTaskId = findRun(goal, runId)?.planTaskId;
  if (!planTaskId) return goal;
  return {
    ...goal,
    work: changeWorkTask(goal.work, planTaskId, (task) => ({
      ...task,
      appUses: [...task.appUses, use],
    })),
  };
}

function keepWebFinding(goal: GoalView, runId: string | null, finding: WebFinding): GoalView {
  const planTaskId = findRun(goal, runId)?.planTaskId;
  if (!planTaskId) return { ...goal, webFindings: [...goal.webFindings, finding] };
  return {
    ...goal,
    work: changeWorkTask(goal.work, planTaskId, (task) => ({
      ...task,
      webFindings: [...task.webFindings, finding],
    })),
  };
}

function changeOpenCall(
  goal: GoalView,
  runId: string | null,
  openCall: OpenRun['openCall'],
): GoalView {
  return {
    ...goal,
    openRuns: goal.openRuns.map((run) => (run.runId === runId ? { ...run, openCall } : run)),
  };
}

function openModelCall(
  goal: GoalView,
  runId: string | null,
  time: string,
  maxCostUsd: number,
): GoalView {
  const start = new Date(time);
  return changeOpenCall(goal, runId, {
    day: findLocalDay(start),
    hour: start.getHours(),
    maxCostUsd,
  });
}

function closeModelCall(
  goal: GoalView,
  runId: string | null,
  cost: Cost,
  usage: Usage | null,
): GoalView {
  const run = findRun(goal, runId);
  if (!run?.openCall) return goal;
  const { modelId, agentId, openCall } = run;
  const { day, hour } = openCall;
  const dayCost = goal.costByDay[day] ?? { costUsd: 0, unconfirmedCostUsd: 0 };
  return {
    ...changeOpenCall(goal, runId, null),
    ...addCost(goal, cost),
    costByDay: { ...goal.costByDay, [day]: addCost(dayCost, cost) },
    tokenEntries: addTokenEntry(goal.tokenEntries, {
      day,
      hour,
      modelId,
      agentId,
      ...countAnswer(usage, cost.costUsd),
    }),
  };
}

function endRun(goal: GoalView, run: OpenRun, reason: RunEndReason): GoalView {
  const { runId, planTaskId } = run;
  const unconfirmedCostUsd = run.openCall?.maxCostUsd ?? 0;
  const closed = closeModelCall(goal, runId, { costUsd: 0, unconfirmedCostUsd }, null);
  const outcome = {
    foundProblems: hasFoundProblems(goal, run),
    isCheckDisputed: goal.isCheckDisputed,
  };
  return withAgentState(
    {
      ...closed,
      openRuns: closed.openRuns.filter((openRun) => openRun.runId !== runId),
      work: isTaskFailure(reason)
        ? changeWorkTask(goal.work, planTaskId, (task) => ({ ...task, hasFailed: true }))
        : goal.work,
    },
    run.agentId,
    reason === 'completed' ? describeFinishedRun(run, outcome) : describeFailedRun(run, reason),
  );
}

function hasFoundProblems(goal: GoalView, { taskKind, planTaskId }: OpenRun): boolean {
  if (taskKind === 'check') return (goal.check?.findings.length ?? 0) > 0;
  if (taskKind !== 'checkDocument') return false;
  return (findWorkTask(goal.work ?? [], planTaskId).findings?.length ?? 0) > 0;
}

function addCost(total: Cost, cost: Cost): Cost {
  return {
    costUsd: total.costUsd + cost.costUsd,
    unconfirmedCostUsd: total.unconfirmedCostUsd + cost.unconfirmedCostUsd,
  };
}

function addUp(amounts: number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0);
}

function shortenToTitle(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length <= 60 ? line : `${line.slice(0, 57).trimEnd()}...`;
}

function dropSkillName(title: string, name: string): string {
  const start = `/${name} `;
  return title.toLowerCase().startsWith(start) ? title.slice(start.length) : title;
}

function withAgentState(goal: GoalView, agentId: AgentId, state: AgentState): GoalView {
  return { ...goal, agents: { ...goal.agents, [agentId]: state } };
}

function letEveryoneRest(goal: GoalView): Record<AgentId, AgentState> {
  return changeAgentStates(goal, () => RESTING);
}

function endProblems(goal: GoalView): Record<AgentId, AgentState> {
  return changeAgentStates(goal, (state) => (state.activity === 'problem' ? RESTING : state));
}

function changeAgentStates(
  { agents }: GoalView,
  change: (state: AgentState) => AgentState,
): Record<AgentId, AgentState> {
  const changed = Object.entries(agents).map(([id, state]) => [id, change(state)] as const);
  return { ...agents, ...Object.fromEntries(changed) };
}

function withRunState(
  goal: GoalView,
  runId: string | null,
  describe: (run: OpenRun) => AgentState | undefined,
): GoalView {
  const run = findRun(goal, runId);
  const state = run && describe(run);
  return state ? withAgentState(goal, run.agentId, state) : goal;
}

function findAgentTimes(
  before: GoalView,
  after: GoalView,
  time: string,
): Record<AgentId, string> {
  const agentIds = Object.keys(after.agents) as AgentId[];
  const changedIds = agentIds.filter(
    (id) => before.agents[id]?.detail !== after.agents[id]?.detail,
  );
  return { ...before.agentsSince, ...Object.fromEntries(changedIds.map((id) => [id, time])) };
}

function endOpenRequest(state: AgentState): AgentState {
  return state.activity === 'handingOver' || state.activity === 'needsOwner' ? RESTING : state;
}

function applyApprovalAnswer(
  goal: GoalView,
  answer: EventDataByType['approval.answered'],
): GoalView {
  const { subject = 'requirements', version, planTaskId = null } = answer;
  if (answer.approved) {
    return {
      ...goal,
      stage: APPROVED_STAGES[subject],
      isPageApproved: true,
      waitingTaskId: null,
      work: changeWorkTask(goal.work, planTaskId, (task) => ({ ...task, isAccepted: true })),
      agents: letEveryoneRest(goal),
      conversation: [...goal.conversation, { kind: 'approved', subject, version, planTaskId }],
    };
  }
  if (subject === 'document' || subject === 'result') {
    const { comment } = answer;
    return {
      ...goal,
      stage: 'working',
      waitingTaskId: null,
      work: changeWorkTask(goal.work, planTaskId, (task) => ({
        ...task,
        openCorrection: comment,
        ownerWords: [...task.ownerWords, comment],
      })),
      conversation: [
        ...goal.conversation,
        { kind: 'ownerText', text: `${planTaskId}: ${comment}`, files: [] },
      ],
    };
  }
  if (subject === 'plan') {
    return {
      ...goal,
      stage: 'working',
      openPlanCorrection: answer.comment,
      conversation: [
        ...goal.conversation,
        { kind: 'ownerText', text: answer.comment, files: [] },
      ],
    };
  }
  return {
    ...goal,
    stage: 'working',
    openCorrection: answer.comment,
    ownerWords: [...goal.ownerWords, answer.comment],
    conversation: [
      ...goal.conversation,
      { kind: 'ownerText', text: answer.comment, files: [] },
    ],
  };
}
