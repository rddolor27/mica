import type { HarnessEvent, WebFinding } from '../shared/events.ts';
import type { AgentRun } from './agentLoop.ts';
import { calculateSearchCostUsd, canFailedCallCost, estimateMaxSearchCostUsd } from './cost.ts';
import type { WebSearchRequest } from './model.ts';
import type { ChosenModel } from './modelChooser.ts';
import type { RunEvent } from './toolParts.ts';

const MAX_SEARCHES_PER_QUESTION = 2;
const MAX_ANSWER_TOKENS = 6000;
const TIME_LIMIT_MS = 90_000;
const PRIVATE_DETAILS = [/\S+@\S+\.\S+/, /(?:\d[\s().-]*){9,}/];

export type WebSearchOutcome = { ok: true; finding: WebFinding } | { ok: false; message: string };

export function canSearchWeb({ model, provider }: ChosenModel): boolean {
  return model.webSearch !== null && provider.searchWeb !== undefined;
}

export async function searchWeb(
  run: AgentRun,
  question: string,
  runEvents: HarnessEvent[],
  record: (event: RunEvent) => void,
  runSignal: AbortSignal,
): Promise<WebSearchOutcome> {
  const { provider, model, role } = run;
  if (!provider.searchWeb) return refuse('This model cannot search the web.');
  if (PRIVATE_DETAILS.some((pattern) => pattern.test(question))) {
    return refuse('Not sent. The question has an email address or a long number in it.');
  }
  if (countSearches(runEvents) >= role.maxWebSearches) {
    return refuse(`Not sent. You have used all ${role.maxWebSearches} searches of this task.`);
  }

  const timeSignal = AbortSignal.timeout(TIME_LIMIT_MS);
  const request: WebSearchRequest = {
    model,
    instructions: run.searchInstructions,
    question,
    maxSearches: MAX_SEARCHES_PER_QUESTION,
    maxOutputTokens: MAX_ANSWER_TOKENS,
    signal: AbortSignal.any([runSignal, timeSignal]),
  };
  const startTime = new Date();
  const latestEndTime = new Date(startTime.getTime() + TIME_LIMIT_MS);
  const maxCostUsd = estimateMaxSearchCostUsd(request, startTime, latestEndTime);
  const limitProblem = run.findLimitProblem(maxCostUsd);
  if (limitProblem) return recordFailure(limitProblem.message, 0);

  record({ type: 'search.requested', data: { maxCostUsd } });
  try {
    const reply = await provider.searchWeb(request);
    if (!reply.ok) {
      return recordFailure(reply.message, canFailedCallCost(reply.kind) ? maxCostUsd : 0);
    }
    const { text, sources, problem, searchCount, usage } = reply;
    const finding: WebFinding = { question, text, sources };
    const costUsd = calculateSearchCostUsd(model, usage, searchCount, new Date());
    record({ type: 'search.answered', data: { finding, problem, searchCount, usage, costUsd } });
    if (problem) return refuse(`The search did not work: ${problem}`);
    return sources.length > 0
      ? { ok: true, finding }
      : refuse('The search worked, but it found no source that answers this question.');
  } catch (error) {
    if (!request.signal.aborted) throw error;
    const reason = runSignal.aborted
      ? 'Stopped before the answer came.'
      : `${provider.label} did not answer within ${TIME_LIMIT_MS / 1000} seconds.`;
    return recordFailure(reason, maxCostUsd);
  }

  function recordFailure(message: string, unconfirmedCostUsd: number): WebSearchOutcome {
    record({ type: 'search.failed', data: { question, message, unconfirmedCostUsd } });
    return refuse(message);
  }
}

function countSearches(runEvents: HarnessEvent[]): number {
  return runEvents.filter(({ type }) => type === 'search.requested').length;
}

function refuse(message: string): WebSearchOutcome {
  return { ok: false, message };
}
