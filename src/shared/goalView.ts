import type {
  Answer,
  Finding,
  HarnessEvent,
  Question,
  RequirementsPage,
  RoleId,
  RunEndReason,
  TaskKind,
  Understanding,
} from './events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from './events.ts';

export type Activity =
  | 'resting'
  | 'handingOver'
  | 'reading'
  | 'thinking'
  | 'writing'
  | 'checking'
  | 'needsOwner'
  | 'problem'
  | 'done';

export type AgentState = { activity: Activity; detail: string };

export type ConversationItem =
  | { kind: 'ownerText'; text: string }
  | { kind: 'understanding'; understanding: Understanding }
  | { kind: 'ownerAnswers'; answers: Answer[]; comment: string }
  | { kind: 'pageSaved'; version: number; requirementCount: number }
  | { kind: 'pageChecked'; version: number; findings: Finding[] }
  | { kind: 'pageKept'; reason: string }
  | { kind: 'approved'; version: number }
  | { kind: 'paused'; message: string };

export type Stage = 'working' | 'needsAnswers' | 'needsApproval' | 'approved' | 'paused';

type OpenRun = { runId: string; roleId: RoleId; taskKind: TaskKind };

export type GoalView = {
  id: string;
  title: string;
  stage: Stage;
  conversation: ConversationItem[];
  ownerWords: string[];
  answers: Answer[];
  isUnderstood: boolean;
  pendingQuestions: { callId: string; questions: Question[] } | null;
  openRun: OpenRun | null;
  page: RequirementsPage | null;
  pageVersion: number;
  check: { version: number; findings: Finding[] } | null;
  isCheckDisputed: boolean;
  failedCheckCount: number;
  openCorrection: string | null;
  agents: Record<RoleId, AgentState>;
  modelCallCount: number;
  costUsd: number;
};

const RESTING: AgentState = { activity: 'resting', detail: 'Resting' };

const ROLE_NAMES: Record<RoleId, string> = {
  orchestrator: 'the orchestrator',
  'business-analyst': 'the business analyst',
  qa: 'QA',
};

const TOOL_STATES: Record<string, AgentState> = {
  share_understanding: { activity: 'writing', detail: 'Writing down what it understood' },
  save_requirements: { activity: 'writing', detail: 'Writing the requirements' },
  change_requirements: { activity: 'writing', detail: 'Changing the requirements' },
  keep_page: { activity: 'writing', detail: 'Explaining why QA is wrong' },
  report_check: { activity: 'checking', detail: 'Writing down what it found' },
};

const FINISHED_DETAILS: Record<TaskKind, string> = {
  understand: 'Wrote the requirements',
  write: 'Wrote the requirements',
  fix: 'Answered QA',
  revise: 'Changed what you asked for',
  check: 'Checked the requirements',
};

export function applyEvent(goal: GoalView | undefined, event: HarnessEvent): GoalView {
  if (event.type === 'goal.created') return createGoalView(event.goalId, event.data.text);
  if (!goal) throw new Error(`Event ${event.seq} belongs to a goal that was never created`);

  switch (event.type) {
    case 'goal.paused':
      return {
        ...goal,
        stage: 'paused',
        pendingQuestions: null,
        conversation: [...goal.conversation, { kind: 'paused', message: event.data.message }],
      };

    case 'task.assigned':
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
        },
      };

    case 'model.requested':
      return withAgentState(goal, event.roleId, describeModelWait(goal, event.data.turn));

    case 'model.responded':
      return {
        ...goal,
        modelCallCount: goal.modelCallCount + 1,
        costUsd: goal.costUsd + event.data.costUsd,
      };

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
          { kind: 'pageSaved', version, requirementCount: page.requirements.length },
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

    case 'approval.requested':
      return withAgentState({ ...goal, stage: 'needsApproval' }, 'orchestrator', {
        activity: 'needsOwner',
        detail: 'Needs your approval',
      });

    case 'approval.answered':
      return applyApprovalAnswer(goal, event.data);

    case 'run.ended':
      return withAgentState(
        { ...goal, openRun: null },
        event.roleId,
        describeEndedRun(goal, event.data.reason),
      );
  }
}

export function needsOwner(goal: GoalView): boolean {
  return goal.stage === 'needsAnswers' || goal.stage === 'needsApproval';
}

export function collectQuotableWords(goal: GoalView): string[] {
  const chosenAnswers = goal.answers
    .map((answer) => answer.answer)
    .filter((answer) => answer !== '' && answer !== OWNER_LEAVES_IT_TO_ANALYST);
  return [...goal.ownerWords, ...chosenAnswers];
}

function createGoalView(id: string, text: string): GoalView {
  return {
    id,
    title: shortenToTitle(text),
    stage: 'working',
    conversation: [{ kind: 'ownerText', text }],
    ownerWords: [text],
    answers: [],
    isUnderstood: false,
    pendingQuestions: null,
    openRun: null,
    page: null,
    pageVersion: 0,
    check: null,
    isCheckDisputed: false,
    failedCheckCount: 0,
    openCorrection: null,
    agents: { orchestrator: RESTING, 'business-analyst': RESTING, qa: RESTING },
    modelCallCount: 0,
    costUsd: 0,
  };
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

function describeModelWait(goal: GoalView, turn: number): AgentState {
  if (turn > 1) return { activity: 'thinking', detail: 'Thinking' };
  if (goal.openRun?.taskKind === 'check') {
    return { activity: 'checking', detail: 'Comparing the page with your words' };
  }
  return { activity: 'reading', detail: 'Reading what you said' };
}

function describeEndedRun(goal: GoalView, reason: RunEndReason): AgentState {
  if (reason === 'completed' && goal.openRun) {
    return { activity: 'done', detail: FINISHED_DETAILS[goal.openRun.taskKind] };
  }
  if (reason === 'stoppedByOwner') return { activity: 'resting', detail: 'Stopped by you' };
  if (reason === 'interrupted') return { activity: 'resting', detail: 'Interrupted' };
  return { activity: 'problem', detail: 'Had a problem' };
}

function applyApprovalAnswer(
  goal: GoalView,
  answer: { version: number; approved: boolean; comment: string },
): GoalView {
  if (answer.approved) {
    return {
      ...goal,
      stage: 'approved',
      agents: { orchestrator: RESTING, 'business-analyst': RESTING, qa: RESTING },
      conversation: [...goal.conversation, { kind: 'approved', version: answer.version }],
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
