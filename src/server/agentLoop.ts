import { isDeepStrictEqual } from 'node:util';
import type {
  EndState,
  HarnessEvent,
  RoleId,
  RunEndReason,
  ToolCall,
} from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import type { ModelEntry } from '../shared/models.ts';
import {
  calculateCostUsd,
  canFailedCallCost,
  estimateMaxCostUsd,
  type LimitProblem,
} from './cost.ts';
import type { EventLog, FileText } from './eventLog.ts';
import type { Message, ModelProvider, ModelRequest } from './model.ts';
import { findSchemaProblem } from './schema.ts';
import { describeFiles } from './taskMessage.ts';
import type { LoadedRole } from './team.ts';
import type { RunEvent, Tool, ToolOutcome } from './toolParts.ts';
import { searchWeb } from './webSearch.ts';

const MAX_IDENTICAL_CALLS = 3;
const MAX_TOOL_REMINDERS = 1;
const LOCAL_MODEL_TIME_FACTOR = 4;

export type RunOutcome =
  | { status: 'waitingForOwner' }
  | { status: 'ended'; reason: RunEndReason; message: string };

export type RunRecord = {
  runId: string;
  goalId: string;
  roleId: RoleId;
  agentName: string;
  log: EventLog;
};

export type RunProblem = { reason: RunEndReason; message: string };

export const STOPPED_BY_OWNER: RunProblem = {
  reason: 'stoppedByOwner',
  message: 'You stopped the work.',
};

export type AgentRun = RunRecord & {
  role: LoadedRole;
  model: ModelEntry;
  provider: ModelProvider;
  tools: Tool[];
  searchInstructions: string;
  planTaskId: string | null;
  acceptsPlainAnswer: boolean;
  showAnswerSoFar: ((text: string) => void) | null;
  readGoal(): GoalView;
  findLimitProblem(maxCostUsd: number): LimitProblem | null;
  isComputerBusy(): boolean;
  waitForFinishedCall(signal: AbortSignal): Promise<void>;
};

type FinishedCall = ToolCall & { resultText: string };

type RunProgress = {
  messages: Message[];
  fileIds: string[];
  turnCount: number;
  finishedCalls: FinishedCall[];
  openCalls: ToolCall[];
  lastEndState: EndState | null;
  lastText: string;
  answersWithoutCall: number;
  isWaiting: boolean;
};

type TurnOutcome = 'answered' | 'waited' | RunProblem;

export async function continueRun(run: AgentRun, stopSignal: AbortSignal): Promise<RunOutcome> {
  let timeSignal = AbortSignal.timeout(findMaxDurationMs(run));

  while (true) {
    const signal = AbortSignal.any([stopSignal, timeSignal]);
    if (stopSignal.aborted) return endRun(run, STOPPED_BY_OWNER.reason, STOPPED_BY_OWNER.message);
    if (timeSignal.aborted) {
      return endRun(run, 'timeLimit', `${run.agentName} took longer than its time limit.`);
    }

    const progress = rebuildRunProgress(run.log.readRun(run.runId));
    const openCall = progress.openCalls[0];
    if (openCall) {
      if (countUselessRepeats(progress.finishedCalls, openCall) + 1 >= MAX_IDENTICAL_CALLS) {
        return endRun(run, 'repeatedCall', `${run.agentName} kept repeating the same step.`);
      }
      const outcome = await runToolCall(run, openCall, signal);
      if (outcome.status === 'waitingForOwner') return outcome;
      if (outcome.completesRun) return endRun(run, 'completed', '');
      continue;
    }

    const { lastEndState, lastText } = progress;
    if (run.acceptsPlainAnswer && lastEndState === 'finished' && lastText !== '') {
      appendRunEvent(run, { type: 'owner.told', data: { text: lastText, workGoesOn: false } });
      return endRun(run, 'completed', '');
    }
    const failure = canStillUseTool(progress) ? null : findEndStateFailure(lastEndState);
    if (failure) return endRun(run, failure.reason, `${run.agentName} ${failure.message}`);
    if (progress.turnCount >= run.role.maxTurns) {
      return endRun(
        run,
        'turnLimit',
        `${run.agentName} did not finish in ${run.role.maxTurns} steps.`,
      );
    }

    const turnOutcome = await requestModelTurn(run, progress, signal);
    if (turnOutcome === 'waited') timeSignal = AbortSignal.timeout(findMaxDurationMs(run));
    else if (turnOutcome !== 'answered') {
      return endRun(run, turnOutcome.reason, turnOutcome.message);
    }
  }
}

export function endRun(run: RunRecord, reason: RunEndReason, message: string): RunOutcome {
  const { openCalls } = rebuildRunProgress(run.log.readRun(run.runId));
  for (const call of openCalls) {
    appendRunEvent(run, {
      type: 'tool.finished',
      data: { callId: call.id, succeeded: false, resultText: `No result. The task ended: ${reason}.` },
    });
  }
  appendRunEvent(run, { type: 'run.ended', data: { reason, message } });
  return { status: 'ended', reason, message };
}

function appendRunEvent(run: RunRecord, event: RunEvent): void {
  run.log.append({ ...event, goalId: run.goalId, runId: run.runId, roleId: run.roleId });
}

async function requestModelTurn(
  run: AgentRun,
  progress: RunProgress,
  signal: AbortSignal,
): Promise<TurnOutcome> {
  const request: ModelRequest = {
    model: run.model,
    instructions: run.role.instructions,
    messages: addFiles(progress.messages, run.log.readFiles(progress.fileIds)),
    tools: run.tools.map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    })),
    maxOutputTokens: Math.min(run.role.maxOutputTokens, run.model.maxOutputTokens),
    signal,
  };
  const startTime = new Date();
  const latestEndTime = new Date(startTime.getTime() + findMaxDurationMs(run));
  const maxCostUsd = estimateMaxCostUsd(request, startTime, latestEndTime);
  const limitProblem = run.findLimitProblem(maxCostUsd);
  if (limitProblem && !limitProblem.canPass) return limitProblem;
  if (limitProblem || run.isComputerBusy()) {
    const message = limitProblem
      ? 'Waiting for room under a spending limit'
      : 'Waiting for the model on this computer';
    if (!progress.isWaiting) appendRunEvent(run, { type: 'run.waiting', data: { message } });
    await run.waitForFinishedCall(signal);
    return 'waited';
  }

  const turn = progress.turnCount + 1;
  const showEngineStart = (engineLabel: string, isStarting: boolean) =>
    appendRunEvent(
      run,
      isStarting
        ? { type: 'engine.starting', data: { engineLabel } }
        : { type: 'engine.started', data: { engineLabel, turn } },
    );
  let answerSoFar = '';
  const showAnswerSoFar = (text: string) => {
    answerSoFar = text;
    run.showAnswerSoFar?.(text);
  };
  appendRunEvent(run, { type: 'model.requested', data: { turn, maxCostUsd } });
  try {
    const reply = await run.provider.requestReply({
      ...request,
      showEngineStart,
      ...(run.showAnswerSoFar && { showAnswerSoFar }),
    });
    if (!reply.ok) {
      const unconfirmedCostUsd = canFailedCallCost(reply.kind) ? maxCostUsd : 0;
      recordFailedCall(run, reply.message, unconfirmedCostUsd, answerSoFar);
      return { reason: 'modelError', message: reply.message };
    }
    const { message, endState, usage } = reply;
    const costUsd = calculateCostUsd(run.model, usage, new Date());
    appendRunEvent(run, { type: 'model.responded', data: { message, endState, usage, costUsd } });
    return 'answered';
  } catch (error) {
    if (!signal.aborted) throw error;
    recordFailedCall(run, 'Stopped before the answer came.', maxCostUsd, answerSoFar);
    return 'answered';
  }
}

function addFiles(messages: Message[], files: FileText[]): Message[] {
  const [first, ...others] = messages;
  if (files.length === 0 || first?.role !== 'user') return messages;
  return [{ ...first, text: `${describeFiles(files)}\n\n${first.text}` }, ...others];
}

function recordFailedCall(
  run: AgentRun,
  message: string,
  unconfirmedCostUsd: number,
  answerSoFar: string,
): void {
  appendRunEvent(run, {
    type: 'model.failed',
    data: { message, unconfirmedCostUsd, ...(answerSoFar.trim() !== '' && { answerSoFar }) },
  });
}

function findMaxDurationMs(run: AgentRun): number {
  const timeFactor = run.model.runsLocally ? LOCAL_MODEL_TIME_FACTOR : 1;
  return run.role.maxMinutes * 60_000 * timeFactor;
}

async function runToolCall(
  run: AgentRun,
  call: ToolCall,
  signal: AbortSignal,
): Promise<ToolOutcome> {
  const runEvents = run.log.readRun(run.runId);
  const isRequested = runEvents.some(
    (event) => event.type === 'tool.requested' && event.data.callId === call.id,
  );
  if (!isRequested) {
    appendRunEvent(run, {
      type: 'tool.requested',
      data: { callId: call.id, toolName: call.name, input: call.input },
    });
  }
  const outcome = await executeTool(run, call, runEvents, signal);
  if (outcome.status === 'finished') {
    const { succeeded, resultText } = outcome;
    appendRunEvent(run, {
      type: 'tool.finished',
      data: { callId: call.id, succeeded, resultText },
    });
  }
  return outcome;
}

async function executeTool(
  run: AgentRun,
  call: ToolCall,
  runEvents: HarnessEvent[],
  signal: AbortSignal,
): Promise<ToolOutcome> {
  const record = (event: RunEvent) => appendRunEvent(run, event);
  const tool = run.tools.find((candidate) => candidate.name === call.name);
  if (wasRequestedBeforeAnswers(call, runEvents)) {
    return {
      status: 'finished',
      succeeded: false,
      resultText: 'Not run. The owner has just answered your questions. Read the answers first.',
      completesRun: false,
    };
  }
  const problem = tool
    ? findSchemaProblem(call.input, tool.inputSchema, 'input')
    : `There is no tool called ${call.name}. Use one of: ${run.tools.map(({ name }) => name).join(', ')}`;
  if (!tool || problem) {
    return {
      status: 'finished',
      succeeded: false,
      resultText: `${problem}. Correct it and call the tool again.`,
      completesRun: false,
    };
  }
  return tool.execute(call.input, {
    callId: call.id,
    goal: run.readGoal(),
    readFiles: () => run.log.readFiles(run.readGoal().files.map(({ id }) => id)),
    planTaskId: run.planTaskId,
    runEvents,
    signal,
    record,
    searchWeb: (question) => searchWeb(run, question, runEvents, record, signal),
  });
}

function wasRequestedBeforeAnswers(call: ToolCall, runEvents: HarnessEvent[]): boolean {
  const latest = runEvents.findLast(
    ({ type }) => type === 'model.responded' || type === 'owner.answered',
  );
  return latest?.type === 'owner.answered' && latest.data.callId !== call.id;
}

function canStillUseTool({ lastEndState, answersWithoutCall }: RunProgress): boolean {
  return lastEndState === 'finished' && answersWithoutCall <= MAX_TOOL_REMINDERS;
}

function remindToAnswer(toolNames: string[]): Message {
  const text =
    toolNames.length === 0
      ? 'Your answer was empty. Write it now.'
      : `Nobody reads this text, and nothing is delivered yet. Only a tool call counts. Call one of your tools now: ${toolNames.join(', ')}.`;
  return { role: 'user', text };
}

function findEndStateFailure(endState: EndState | null): RunProblem | null {
  switch (endState) {
    case null:
    case 'toolCalls':
      return null;
    case 'finished':
      return { reason: 'noDeliverable', message: 'stopped without delivering a result.' };
    case 'cutOff':
      return { reason: 'cutOff', message: 'was cut off because its answer was too long.' };
    case 'refused':
      return { reason: 'refused', message: 'refused to do this task.' };
  }
}

function rebuildRunProgress(events: HarnessEvent[]): RunProgress {
  const progress: RunProgress = {
    messages: [],
    fileIds: [],
    turnCount: 0,
    finishedCalls: [],
    openCalls: [],
    lastEndState: null,
    lastText: '',
    answersWithoutCall: 0,
    isWaiting: false,
  };
  let toolNames: string[] = [];
  for (const event of events) {
    progress.isWaiting = event.type === 'run.waiting';
    if (event.type === 'run.started') {
      progress.messages.push({ role: 'user', text: event.data.taskMessage });
      progress.fileIds = event.data.fileIds ?? [];
      toolNames = event.data.toolNames;
    }
    if (event.type === 'model.responded') {
      const { message, endState } = event.data;
      const usableCalls = endState === 'toolCalls' ? message.toolCalls : [];
      progress.messages.push(message);
      progress.turnCount += 1;
      progress.openCalls.push(...usableCalls);
      progress.lastEndState = endState;
      progress.lastText = message.text.trim();
      if (endState === 'finished') {
        progress.answersWithoutCall += 1;
        progress.messages.push(remindToAnswer(toolNames));
      }
    }
    if (event.type === 'tool.finished') {
      const { callId, succeeded, resultText } = event.data;
      const result = { callId, succeeded, text: resultText };
      const lastMessage = progress.messages.at(-1);
      if (lastMessage?.role === 'toolResults') lastMessage.results.push(result);
      else progress.messages.push({ role: 'toolResults', results: [result] });
      const finished = progress.openCalls.filter((call) => call.id === callId);
      progress.finishedCalls.push(...finished.map((call) => ({ ...call, resultText })));
      progress.openCalls = progress.openCalls.filter((call) => call.id !== callId);
    }
  }
  return progress;
}

function countUselessRepeats(calls: FinishedCall[], call: ToolCall): number {
  const identicalCalls = calls.filter(
    (other) => other.name === call.name && isDeepStrictEqual(other.input, call.input),
  );
  const lastResult = identicalCalls.at(-1)?.resultText;
  return identicalCalls.filter(({ resultText }) => resultText === lastResult).length;
}
