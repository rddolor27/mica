import { isDeepStrictEqual } from 'node:util';
import type { EndState, HarnessEvent, RunEndReason, ToolCall } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import type { EventLog } from './eventLog.ts';
import type { Message, ModelProvider } from './model.ts';
import { findSchemaProblem } from './schema.ts';
import type { LoadedRole } from './team.ts';
import type { RunEvent, Tool, ToolOutcome } from './tools.ts';

const MAX_IDENTICAL_CALLS = 3;

export type RunOutcome =
  | { status: 'waitingForOwner' }
  | { status: 'ended'; reason: RunEndReason; message: string };

export type AgentRun = {
  runId: string;
  goalId: string;
  role: LoadedRole;
  provider: ModelProvider;
  tools: Tool[];
  log: EventLog;
  readGoal(): GoalView;
};

type RunProgress = {
  messages: Message[];
  turnCount: number;
  toolCalls: ToolCall[];
  openCalls: ToolCall[];
  lastEndState: EndState | null;
};

export async function continueRun(run: AgentRun, stopSignal: AbortSignal): Promise<RunOutcome> {
  const timeSignal = AbortSignal.timeout(run.role.maxMinutes * 60_000);
  const signal = AbortSignal.any([stopSignal, timeSignal]);

  while (true) {
    if (stopSignal.aborted) return endRun(run, 'stoppedByOwner', 'You stopped the work.');
    if (timeSignal.aborted) {
      return endRun(run, 'timeLimit', `${run.role.title} took longer than its time limit.`);
    }

    const progress = rebuildRunProgress(run.log.readRun(run.runId));
    const openCall = progress.openCalls[0];
    if (openCall) {
      if (countIdenticalCalls(progress.toolCalls, openCall) >= MAX_IDENTICAL_CALLS) {
        return endRun(run, 'repeatedCall', `${run.role.title} kept repeating the same step.`);
      }
      const outcome = runToolCall(run, openCall);
      if (outcome.status === 'waitingForOwner') return outcome;
      if (outcome.completesRun) return endRun(run, 'completed', '');
      continue;
    }

    const failure = findEndStateFailure(progress.lastEndState);
    if (failure) return endRun(run, failure.reason, `${run.role.title} ${failure.message}`);
    if (progress.turnCount >= run.role.maxTurns) {
      return endRun(
        run,
        'turnLimit',
        `${run.role.title} did not finish within ${run.role.maxTurns} turns.`,
      );
    }

    const problem = await requestModelTurn(run, progress, signal);
    if (problem) return endRun(run, 'modelError', problem);
  }
}

export function endRun(run: AgentRun, reason: RunEndReason, message: string): RunOutcome {
  const { openCalls } = rebuildRunProgress(run.log.readRun(run.runId));
  for (const call of openCalls) {
    appendRunEvent(run, {
      type: 'tool.finished',
      data: { callId: call.id, succeeded: false, resultText: `Not run. The task ended: ${reason}.` },
    });
  }
  appendRunEvent(run, { type: 'run.ended', data: { reason, message } });
  return { status: 'ended', reason, message };
}

export function appendRunEvent(run: AgentRun, event: RunEvent): void {
  run.log.append({ ...event, goalId: run.goalId, runId: run.runId, roleId: run.role.id });
}

async function requestModelTurn(
  run: AgentRun,
  progress: RunProgress,
  signal: AbortSignal,
): Promise<string | null> {
  appendRunEvent(run, { type: 'model.requested', data: { turn: progress.turnCount + 1 } });
  try {
    const reply = await run.provider.requestReply({
      modelId: run.role.modelId,
      instructions: run.role.instructions,
      messages: progress.messages,
      tools: run.tools.map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      })),
      maxOutputTokens: run.role.maxOutputTokens,
      signal,
    });
    if (!reply.ok) return reply.message;
    const { message, endState, usage, costUsd } = reply;
    appendRunEvent(run, { type: 'model.responded', data: { message, endState, usage, costUsd } });
    return null;
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}

function runToolCall(run: AgentRun, call: ToolCall): ToolOutcome {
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
  const outcome = executeTool(run, call, runEvents);
  if (outcome.status === 'finished') {
    const { succeeded, resultText } = outcome;
    appendRunEvent(run, {
      type: 'tool.finished',
      data: { callId: call.id, succeeded, resultText },
    });
  }
  return outcome;
}

function executeTool(run: AgentRun, call: ToolCall, runEvents: HarnessEvent[]): ToolOutcome {
  const tool = run.tools.find((candidate) => candidate.name === call.name);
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
    runEvents,
    record: (event) => appendRunEvent(run, event),
  });
}

function findEndStateFailure(
  endState: EndState | null,
): { reason: RunEndReason; message: string } | null {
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
    turnCount: 0,
    toolCalls: [],
    openCalls: [],
    lastEndState: null,
  };
  for (const event of events) {
    if (event.type === 'run.started') {
      progress.messages.push({ role: 'user', text: event.data.taskMessage });
    }
    if (event.type === 'model.responded') {
      const { message, endState } = event.data;
      const usableCalls = endState === 'toolCalls' ? message.toolCalls : [];
      progress.messages.push(message);
      progress.turnCount += 1;
      progress.toolCalls.push(...usableCalls);
      progress.openCalls.push(...usableCalls);
      progress.lastEndState = endState;
    }
    if (event.type === 'tool.finished') {
      const { callId, succeeded, resultText } = event.data;
      const result = { callId, succeeded, text: resultText };
      const lastMessage = progress.messages.at(-1);
      if (lastMessage?.role === 'toolResults') lastMessage.results.push(result);
      else progress.messages.push({ role: 'toolResults', results: [result] });
      progress.openCalls = progress.openCalls.filter((call) => call.id !== callId);
    }
  }
  return progress;
}

function countIdenticalCalls(calls: ToolCall[], call: ToolCall): number {
  return calls.filter(
    (other) => other.name === call.name && isDeepStrictEqual(other.input, call.input),
  ).length;
}
