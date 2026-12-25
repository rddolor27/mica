import type { HarnessEvent, NewEvent } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import type { FileText } from './eventLog.ts';
import type { ToolDescription } from './model.ts';
import type { JsonSchema } from './schema.ts';
import type { WebSearchOutcome } from './webSearch.ts';

export type ToolOutcome =
  | { status: 'waitingForOwner' }
  | { status: 'finished'; succeeded: boolean; resultText: string; completesRun: boolean };

export type ToolContext = {
  callId: string;
  goal: GoalView;
  readFiles(): FileText[];
  planTaskId: string | null;
  runEvents: HarnessEvent[];
  signal: AbortSignal;
  record(event: RunEvent): void;
  searchWeb(question: string): Promise<WebSearchOutcome>;
};

type WithoutOrigin<T> = T extends unknown ? Omit<T, 'goalId' | 'runId' | 'roleId'> : never;

export type RunEvent = WithoutOrigin<NewEvent>;

export type Tool = ToolDescription & {
  execute(input: unknown, context: ToolContext): ToolOutcome | Promise<ToolOutcome>;
};

export function shortText(description: string): JsonSchema {
  return { type: 'string', minLength: 1, maxLength: 600, description };
}

export function succeed(
  resultText: string,
  { completesRun } = { completesRun: false },
): ToolOutcome {
  return { status: 'finished', succeeded: true, resultText, completesRun };
}

export function fail(resultText: string): ToolOutcome {
  return { status: 'finished', succeeded: false, resultText, completesRun: false };
}
