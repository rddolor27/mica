import type { AgentCounts, AgentId } from './agents.ts';
import type { AttachedFile } from './attachedFiles.ts';
import type { TokenEntry } from './tokenUsage.ts';

export type OwnAgentId = `own:${string}`;

export type AuthorId = 'writer' | OwnAgentId;

export type StandardRoleId = 'orchestrator' | 'business-analyst' | 'writer' | 'qa';

export type RoleId = StandardRoleId | OwnAgentId;

export type TaskKind =
  | 'understand'
  | 'write'
  | 'fix'
  | 'revise'
  | 'check'
  | 'plan'
  | 'writeDocument'
  | 'fixDocument'
  | 'checkDocument'
  | SoloTaskKind;

export type SoloTaskKind = 'workInFolder' | 'workOnWeb' | 'answerInChat';

export type ApprovalSubject = 'requirements' | 'plan' | 'document' | 'result';

export type Question = { question: string; why: string; suggestions: string[] };

export type Understanding = { summary: string; points: string[]; questions: Question[] };

export type Answer = { question: string; answer: string };

export type RequirementContent = {
  text: string;
  doneWhen: string;
  basis: 'ownerSaid' | 'inFile' | 'foundOnline' | 'assumed';
  support: string;
};

export type Requirement = RequirementContent & { id: string };

export type LeftOut = { text: string; reason: string };

export type RequirementsPage = {
  title: string;
  goal: string;
  audience: string;
  requirements: Requirement[];
  notIncluded: LeftOut[];
  stillOpen: string[];
};

export type PageDraft = Omit<RequirementsPage, 'requirements'> & {
  requirements: RequirementContent[];
};

export type WebSource = { title: string; url: string };

export type WebFinding = { question: string; text: string; sources: WebSource[] };

export type Finding = { where: string; problem: string };

export type PlanTask = {
  id: string;
  title: string;
  worker: AuthorId | 'business-analyst' | 'qa' | 'owner' | 'newRole';
  newRoleName: string;
  result: string;
  doneWhen: string;
  covers: string[];
  waitsFor: string[];
};

export type Plan = { summary: string; tasks: PlanTask[]; risks: string[] };

export type PlanDraft = Omit<Plan, 'tasks'> & { tasks: Omit<PlanTask, 'id'>[] };

export type TaskDoer = AuthorId | 'owner' | 'nobody';

export type DocumentSection = { heading: string; text: string };

export type TaskDocument = {
  title: string;
  summary: string;
  sections: DocumentSection[];
  openPoints: string[];
};

export type DiffLine = { mark: 'same' | 'added' | 'removed' | 'gap'; text: string };

export type FileChange = { path: string; isNew: boolean; lines: DiffLine[] };

export type SavedFileChange = FileChange & {
  fingerprints?: { before: string | null; after: string };
};

export type CommandRequest = { command: string; reason: string };

export type FolderAction =
  | ({ kind: 'changeFile' } & FileChange)
  | ({ kind: 'runCommand' } & CommandRequest);

export type FilledField = { label: string; text: string };

export type WebAction =
  | { kind: 'openSite'; address: string; isOnThisComputer: boolean; reason: string }
  | { kind: 'press'; page: string; label: string; sendsTo: string; reason: string }
  | { kind: 'fillIn'; page: string; fields: FilledField[]; reason: string };

export type AskedAction = FolderAction | WebAction;

export type PageLook = { address: string; title: string };

export type FolderLook = { did: 'listed' | 'read' | 'searched'; target: string };

export type NotesReading = { path: string; isCut: boolean; problem: string | null };

export type FinishedCommand = {
  command: string;
  exitCode: number | null;
  output: string;
  problem: string | null;
};

export type ToolCall = { id: string; name: string; input: unknown };

export type AssistantMessage = {
  role: 'assistant';
  text: string;
  toolCalls: ToolCall[];
  raw: unknown;
};

export type Usage = {
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
};

export type Cost = { costUsd: number; unconfirmedCostUsd: number };

export type EndState = 'toolCalls' | 'finished' | 'cutOff' | 'refused';

export type RunEndReason =
  | 'completed'
  | 'stoppedByOwner'
  | 'interrupted'
  | 'turnLimit'
  | 'timeLimit'
  | 'goalBudget'
  | 'dayBudget'
  | 'repeatedCall'
  | 'cutOff'
  | 'refused'
  | 'noDeliverable'
  | 'modelError'
  | 'appError';

export type ChatMessage = { writer: 'owner' | 'model'; text: string };

export type SourceChat = { chatId: string; title: string; messages: ChatMessage[] };

export type EventDataByType = {
  'goal.created': {
    text: string;
    project?: string;
    folder?: string;
    isOnWeb?: boolean;
    chatModelId?: string;
    files?: AttachedFile[];
    fromChat?: SourceChat;
    isSample?: true;
  };
  'goal.paused': { reason: RunEndReason; message: string };
  'task.assigned': {
    toRoleId: RoleId;
    taskKind: TaskKind;
    toAgentId?: AgentId;
    planTaskId?: string;
  };
  'run.started': {
    taskKind: TaskKind;
    taskMessage: string;
    toolNames: string[];
    modelId: string;
    instructionsHash: string;
    agentId?: AgentId;
    planTaskId?: string;
    fileIds?: string[];
  };
  'run.waiting': { message: string };
  'model.requested': { turn: number; maxCostUsd?: number };
  'engine.starting': { engineLabel: string };
  'engine.started': { engineLabel: string; turn: number };
  'model.responded': {
    message: AssistantMessage;
    endState: EndState;
    usage: Usage;
    costUsd: number;
  };
  'model.failed': { message: string; unconfirmedCostUsd: number; answerSoFar?: string };
  'tool.requested': { callId: string; toolName: string; input: unknown };
  'tool.finished': { callId: string; succeeded: boolean; resultText: string };
  'search.requested': { maxCostUsd: number };
  'search.answered': {
    finding: WebFinding;
    problem: string | null;
    searchCount: number;
    usage: Usage;
    costUsd: number;
  };
  'search.failed': { question: string; message: string; unconfirmedCostUsd: number };
  'understanding.shared': { callId: string; understanding: Understanding };
  'owner.answered': { callId: string; answers: Answer[]; comment: string };
  'page.saved': { version: number; page: RequirementsPage };
  'page.checked': { version: number; findings: Finding[] };
  'page.kept': { version: number; reason: string };
  'plan.requested': { pageVersion: number };
  'plan.saved': { version: number; plan: Plan };
  'approval.requested': { version: number; subject?: ApprovalSubject; planTaskId?: string };
  'approval.answered': {
    version: number;
    approved: boolean;
    comment: string;
    subject?: ApprovalSubject;
    planTaskId?: string;
  };
  'work.started': {
    planVersion: number;
    doers: Record<string, TaskDoer>;
    agentCounts: AgentCounts;
  };
  'document.saved': { planTaskId: string; version: number; document: TaskDocument };
  'document.checked': { planTaskId: string; version: number; findings: Finding[] };
  'ownerTask.requested': { planTaskId: string };
  'task.leftOut': { planTaskId: string };
  'correction.withdrawn': { comment: string };
  'folder.notesRead': NotesReading;
  'folder.looked': FolderLook;
  'webPage.read': PageLook;
  'permission.requested': { callId: string; action: AskedAction };
  'permission.answered': {
    callId: string;
    allowed: boolean;
    comment: string;
    coversFileChanges: boolean;
  };
  'file.changed': SavedFileChange;
  'file.undone': { changeId: string; path: string; isNew: boolean };
  'command.finished': FinishedCommand;
  'owner.told': { text: string; workGoesOn: boolean };
  'owner.wrote': { text: string; files?: AttachedFile[] };
  'chatModel.chosen': { modelId: string };
  'chat.renamed': { title: string };
  'chat.deleted': {
    chatModelId: string;
    costByDay: Record<string, Cost>;
    tokenEntries: TokenEntry[];
  };
  'sample.removed': { chatModelId?: string };
  'run.ended': { reason: RunEndReason; message: string };
};

type EventType = keyof EventDataByType;

type EventOrigin = { goalId: string; runId: string | null; roleId: RoleId | null };

export type NewEvent = {
  [T in EventType]: EventOrigin & { type: T; data: EventDataByType[T] };
}[EventType];

export type HarnessEvent = NewEvent & {
  seq: number;
  id: string;
  time: string;
  formVersion: 1;
};

export const OWNER_LEAVES_IT_TO_ANALYST = 'You decide';
