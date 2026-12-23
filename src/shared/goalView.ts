import type {
  Answer,
  ApprovalSubject,
  EventDataByType,
  Finding,
  HarnessEvent,
  Plan,
  Question,
  RequirementsPage,
  RoleId,
  RunEndReason,
  TaskKind,
  Understanding,
  WebFinding,
} from './events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from './events.ts';
import { findPageChanges, type PageChanges } from './pageChanges.ts';

export type Activity =
  | 'resting'
  | 'handingOver'
  | 'reading'
  | 'searching'
  | 'thinking'
  | 'writing'
  | 'checking'
  | 'needsOwner'
  | 'problem'
  | 'foundProblems'
  | 'done';

export type AgentState = { activity: Activity; detail: string };

export type ConversationItem =
  | { kind: 'ownerText'; text: string }
  | { kind: 'understanding'; understanding: Understanding }
  | { kind: 'ownerAnswers'; answers: Answer[]; comment: string }
  | { kind: 'webSearched'; finding: WebFinding; problem: string | null }
  | { kind: 'webSearchFailed'; question: string; message: string }
  | { kind: 'pageSaved'; version: number; requirementCount: number; changes: PageChanges | null }
  | { kind: 'pageChecked'; version: number; findings: Finding[] }
  | { kind: 'pageKept'; reason: string }
  | { kind: 'planRequested' }
  | { kind: 'planSaved'; version: number; taskCount: number }
  | { kind: 'approved'; subject: ApprovalSubject; version: number }
  | { kind: 'correctionWithdrawn'; comment: string }
  | { kind: 'paused'; message: string };

export type Stage =
  | 'working'
  | 'needsAnswers'
  | 'needsApproval'
  | 'approved'
  | 'needsPlanApproval'
  | 'planned'
  | 'paused';

type OpenRun = { runId: string; roleId: RoleId; taskKind: TaskKind; modelId: string };

type Cost = { costUsd: number; unconfirmedCostUsd: number };

export type Spending = Cost & { openCallsMaxCostUsd: number };

export type GoalView = {
  id: string;
  title: string;
  stage: Stage;
  pauseReason: RunEndReason | null;
  conversation: ConversationItem[];
  ownerWords: string[];
  answers: Answer[];
  webFindings: WebFinding[];
  isUnderstood: boolean;
  pendingQuestions: { callId: string; questions: Question[] } | null;
  openRun: OpenRun | null;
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
  agents: Record<RoleId, AgentState>;
  agentsSince: Record<RoleId, string>;
  modelCallCount: number;
  openModelCall: { day: string; maxCostUsd: number } | null;
  costUsd: number;
  unconfirmedCostUsd: number;
  costByDay: Record<string, Cost>;
};

export const RESTING: AgentState = { activity: 'resting', detail: 'Resting' };

const ROLE_NAMES: Record<RoleId, string> = {
  orchestrator: 'the orchestrator',
  'business-analyst': 'the business analyst',
  qa: 'QA',
};

const TOOL_STATES: Record<string, AgentState> = {
  search_web: { activity: 'searching', detail: 'Searching the web' },
  share_understanding: { activity: 'writing', detail: 'Writing down what it understood' },
  save_requirements: { activity: 'writing', detail: 'Writing the requirements' },
  change_requirements: { activity: 'writing', detail: 'Changing the requirements' },
  keep_page: { activity: 'writing', detail: 'Explaining why QA is wrong' },
  report_check: { activity: 'checking', detail: 'Writing down what it found' },
  save_plan: { activity: 'writing', detail: 'Writing the plan' },
};

const FINISHED_DETAILS: Record<TaskKind, string> = {
  understand: 'Wrote the requirements',
  write: 'Wrote the requirements',
  fix: 'Fixed what QA found',
  revise: 'Changed what you asked for',
  check: 'Checked the requirements',
  plan: 'Made the plan',
};

export function applyEvent(goal: GoalView | undefined, event: HarnessEvent): GoalView {
  if (event.type === 'goal.created') {
    return createGoalView(event.goalId, event.data.text, event.time);
  }
  if (!goal) throw new Error(`Event ${event.seq} belongs to a goal that was never created`);
  const changedGoal = applyGoalChange(goal, event);
  return { ...changedGoal, agentsSince: findAgentTimes(goal, changedGoal, event.time) };
}

function applyGoalChange(
  goal: GoalView,
  event: Exclude<HarnessEvent, { type: 'goal.created' }>,
): GoalView {
  switch (event.type) {
    case 'goal.paused':
      return {
        ...goal,
        stage: 'paused',
        pauseReason: event.data.reason,
        pendingQuestions: null,
        agents: { ...goal.agents, orchestrator: endHandover(goal.agents.orchestrator) },
        conversation: [...goal.conversation, { kind: 'paused', message: event.data.message }],
      };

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

    case 'task.assigned':
      if (event.data.toRoleId === 'orchestrator') return { ...goal, stage: 'working' };
      return {
        ...goal,
        stage: 'working',
        agents: {
          ...goal.agents,
          orchestrator: {
            activity: 'handingOver',
            detail: `Gave the work to ${ROLE_NAMES[event.data.toRoleId]}`,
          },
        },
      };

    case 'run.started':
      return {
        ...goal,
        openRun: {
          runId: event.runId ?? '',
          roleId: event.roleId ?? 'orchestrator',
          taskKind: event.data.taskKind,
          modelId: event.data.modelId,
        },
      };

    case 'model.requested': {
      const { turn, maxCostUsd = 0 } = event.data;
      return withAgentState(
        openModelCall(goal, event.time, maxCostUsd),
        event.roleId,
        describeModelWait(goal, turn),
      );
    }

    case 'search.requested':
      return openModelCall(goal, event.time, event.data.maxCostUsd);

    case 'search.answered': {
      const { finding, problem, costUsd } = event.data;
      const isUsable = !problem && finding.sources.length > 0;
      return closeModelCall(
        {
          ...goal,
          modelCallCount: goal.modelCallCount + 1,
          webFindings: isUsable ? [...goal.webFindings, finding] : goal.webFindings,
          conversation: [...goal.conversation, { kind: 'webSearched', finding, problem }],
        },
        { costUsd, unconfirmedCostUsd: 0 },
      );
    }

    case 'search.failed': {
      const { question, message, unconfirmedCostUsd } = event.data;
      return closeModelCall(
        {
          ...goal,
          conversation: [...goal.conversation, { kind: 'webSearchFailed', question, message }],
        },
        { costUsd: 0, unconfirmedCostUsd },
      );
    }

    case 'model.responded':
      return closeModelCall(
        { ...goal, modelCallCount: goal.modelCallCount + 1 },
        { costUsd: event.data.costUsd, unconfirmedCostUsd: 0 },
      );

    case 'model.failed':
      return closeModelCall(goal, {
        costUsd: 0,
        unconfirmedCostUsd: event.data.unconfirmedCostUsd,
      });

    case 'tool.requested':
      return withAgentState(goal, event.roleId, TOOL_STATES[event.data.toolName]);

    case 'tool.finished':
      return goal;

    case 'understanding.shared': {
      const { callId, understanding } = event.data;
      const shared: GoalView = {
        ...goal,
        conversation: [...goal.conversation, { kind: 'understanding', understanding }],
      };
      if (understanding.questions.length === 0) return { ...shared, isUnderstood: true };
      return withAgentState(
        {
          ...shared,
          stage: 'needsAnswers',
          pendingQuestions: { callId, questions: understanding.questions },
        },
        event.roleId,
        { activity: 'needsOwner', detail: 'Needs your answers' },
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

    case 'approval.requested': {
      const stage = event.data.subject === 'plan' ? 'needsPlanApproval' : 'needsApproval';
      return withAgentState({ ...goal, stage }, 'orchestrator', {
        activity: 'needsOwner',
        detail: 'Needs your approval',
      });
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
        conversation: [...goal.conversation, { kind: 'correctionWithdrawn', comment }],
      };
    }

    case 'run.ended': {
      const unconfirmedCostUsd = goal.openModelCall?.maxCostUsd ?? 0;
      return withAgentState(
        { ...closeModelCall(goal, { costUsd: 0, unconfirmedCostUsd }), openRun: null },
        event.roleId,
        describeEndedRun(goal, event.data.reason),
      );
    }
  }
}

export function needsOwner(goal: GoalView): boolean {
  return goal.stage === 'needsAnswers' || findOpenApproval(goal) !== null;
}

export function hasStoppedByItself({ stage, pauseReason }: GoalView): boolean {
  return stage === 'paused' && pauseReason !== 'stoppedByOwner' && pauseReason !== 'interrupted';
}

export function isAtSpendingLimit({ stage, pauseReason }: GoalView): boolean {
  return stage === 'paused' && (pauseReason === 'goalBudget' || pauseReason === 'dayBudget');
}

export function findOpenApproval(
  goal: GoalView,
): { subject: ApprovalSubject; version: number } | null {
  if (goal.stage === 'needsApproval') return { subject: 'requirements', version: goal.pageVersion };
  if (goal.stage === 'needsPlanApproval') return { subject: 'plan', version: goal.planVersion };
  return null;
}

export function findOpenCorrection(goal: GoalView): string | null {
  return goal.openCorrection ?? goal.openPlanCorrection;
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
  const { costUsd, unconfirmedCostUsd, openModelCall } = goal;
  return { costUsd, unconfirmedCostUsd, openCallsMaxCostUsd: openModelCall?.maxCostUsd ?? 0 };
}

export function addUpDaySpending(goals: GoalView[], day: string): Spending {
  const costs = goals.flatMap((goal) => goal.costByDay[day] ?? []);
  const openCalls = goals.flatMap(({ openModelCall }) =>
    openModelCall?.day === day ? openModelCall : [],
  );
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

function createGoalView(id: string, text: string, time: string): GoalView {
  return {
    id,
    title: shortenToTitle(text),
    stage: 'working',
    pauseReason: null,
    conversation: [{ kind: 'ownerText', text }],
    ownerWords: [text],
    answers: [],
    webFindings: [],
    isUnderstood: false,
    pendingQuestions: null,
    openRun: null,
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
    agents: { orchestrator: RESTING, 'business-analyst': RESTING, qa: RESTING },
    agentsSince: { orchestrator: time, 'business-analyst': time, qa: time },
    modelCallCount: 0,
    openModelCall: null,
    costUsd: 0,
    unconfirmedCostUsd: 0,
    costByDay: {},
  };
}

function openModelCall(goal: GoalView, time: string, maxCostUsd: number): GoalView {
  return { ...goal, openModelCall: { day: findLocalDay(new Date(time)), maxCostUsd } };
}

function closeModelCall(goal: GoalView, cost: Cost): GoalView {
  if (!goal.openModelCall) return goal;
  const { day } = goal.openModelCall;
  const dayCost = goal.costByDay[day] ?? { costUsd: 0, unconfirmedCostUsd: 0 };
  return {
    ...goal,
    ...addCost(goal, cost),
    openModelCall: null,
    costByDay: { ...goal.costByDay, [day]: addCost(dayCost, cost) },
  };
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

function withAgentState(
  goal: GoalView,
  roleId: RoleId | null,
  state: AgentState | undefined,
): GoalView {
  if (!roleId || !state) return goal;
  return { ...goal, agents: { ...goal.agents, [roleId]: state } };
}

function findAgentTimes(
  before: GoalView,
  after: GoalView,
  time: string,
): Record<RoleId, string> {
  const findTime = (roleId: RoleId) =>
    before.agents[roleId].detail === after.agents[roleId].detail
      ? before.agentsSince[roleId]
      : time;
  return {
    orchestrator: findTime('orchestrator'),
    'business-analyst': findTime('business-analyst'),
    qa: findTime('qa'),
  };
}

function endHandover(state: AgentState): AgentState {
  return state.activity === 'handingOver' ? RESTING : state;
}

function describeModelWait(goal: GoalView, turn: number): AgentState {
  if (turn > 1) return { activity: 'thinking', detail: 'Thinking' };
  if (goal.openRun?.taskKind === 'plan') {
    return { activity: 'reading', detail: 'Reading the approved requirements' };
  }
  if (goal.openRun?.taskKind === 'check') {
    return { activity: 'checking', detail: 'Comparing the page with your words' };
  }
  if (goal.openRun?.taskKind === 'fix') {
    return { activity: 'reading', detail: 'Reading what QA found' };
  }
  return { activity: 'reading', detail: 'Reading what you said' };
}

function describeEndedRun(goal: GoalView, reason: RunEndReason): AgentState {
  if (reason === 'completed' && goal.openRun) return describeFinishedTask(goal, goal.openRun);
  if (reason === 'stoppedByOwner') return { activity: 'resting', detail: 'Stopped by you' };
  if (reason === 'interrupted') return { activity: 'resting', detail: 'Interrupted' };
  if (reason === 'goalBudget' || reason === 'dayBudget') {
    return { activity: 'resting', detail: 'Stopped at a spending limit' };
  }
  return { activity: 'problem', detail: 'Had a problem' };
}

function describeFinishedTask(goal: GoalView, { taskKind }: OpenRun): AgentState {
  if (taskKind === 'check' && goal.check && goal.check.findings.length > 0) {
    return { activity: 'foundProblems', detail: 'Found problems to fix' };
  }
  if (taskKind === 'fix' && goal.isCheckDisputed) {
    return { activity: 'done', detail: 'Told QA why it disagrees' };
  }
  return { activity: 'done', detail: FINISHED_DETAILS[taskKind] };
}

function applyApprovalAnswer(
  goal: GoalView,
  answer: EventDataByType['approval.answered'],
): GoalView {
  const { subject = 'requirements', version } = answer;
  if (answer.approved) {
    return {
      ...goal,
      stage: subject === 'plan' ? 'planned' : 'approved',
      isPageApproved: true,
      agents: { orchestrator: RESTING, 'business-analyst': RESTING, qa: RESTING },
      conversation: [...goal.conversation, { kind: 'approved', subject, version }],
    };
  }
  if (subject === 'plan') {
    return {
      ...goal,
      stage: 'working',
      openPlanCorrection: answer.comment,
      conversation: [...goal.conversation, { kind: 'ownerText', text: answer.comment }],
    };
  }
  return {
    ...goal,
    stage: 'working',
    failedCheckCount: 0,
    openCorrection: answer.comment,
    ownerWords: [...goal.ownerWords, answer.comment],
    conversation: [...goal.conversation, { kind: 'ownerText', text: answer.comment }],
  };
}
