import type { AgentId } from './agents.ts';
import type { AskedAction, RunEndReason, TaskKind } from './events.ts';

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

export type AgentState = { activity: Activity; detail: string; handsTo?: AgentId };

type RunTask = { taskKind: TaskKind; planTaskId: string | null };

export const RESTING: AgentState = { activity: 'resting', detail: 'Resting' };

const TOOL_STATES: Record<string, AgentState> = {
  search_web: { activity: 'searching', detail: 'Searching the web' },
  share_understanding: { activity: 'writing', detail: 'Writing down what it understood' },
  save_requirements: { activity: 'writing', detail: 'Writing the requirements' },
  change_requirements: { activity: 'writing', detail: 'Changing the requirements' },
  keep_page: { activity: 'writing', detail: 'Explaining why QA is wrong' },
  report_check: { activity: 'checking', detail: 'Writing down what it found' },
  save_plan: { activity: 'writing', detail: 'Writing the plan' },
  save_document: { activity: 'writing', detail: 'Writing' },
  use_skill: { activity: 'reading', detail: 'Reading a skill' },
  list_files: { activity: 'reading', detail: 'Looking at the files' },
  read_file: { activity: 'reading', detail: 'Reading a file' },
  search_files: { activity: 'searching', detail: 'Searching in the files' },
  change_file: { activity: 'writing', detail: 'Changing a file' },
  write_file: { activity: 'writing', detail: 'Writing a file' },
  run_command: { activity: 'writing', detail: 'Running a command' },
  open_page: { activity: 'reading', detail: 'Opening a web page' },
  read_page: { activity: 'reading', detail: 'Reading a web page' },
  scroll_page: { activity: 'reading', detail: 'Reading a web page' },
  go_back: { activity: 'reading', detail: 'Going back a page' },
  press: { activity: 'writing', detail: 'Pressing something on a web page' },
  fill_in: { activity: 'writing', detail: 'Filling in a form' },
  read_app_tool: { activity: 'reading', detail: 'Reading how an app works' },
  use_app_tool: { activity: 'writing', detail: 'Using an app' },
  tell_owner: { activity: 'writing', detail: 'Writing to you' },
};

const ACTION_TOOLS: Record<AskedAction['kind'], string> = {
  changeFile: 'change_file',
  runCommand: 'run_command',
  openSite: 'open_page',
  press: 'press',
  fillIn: 'fill_in',
  useApp: 'use_app_tool',
};

const FIRST_READING: Record<TaskKind, AgentState> = {
  understand: { activity: 'reading', detail: 'Reading what you said' },
  write: { activity: 'reading', detail: 'Reading what you said' },
  fix: { activity: 'reading', detail: 'Reading what QA found' },
  revise: { activity: 'reading', detail: 'Reading what you said' },
  check: { activity: 'checking', detail: 'Comparing the page with your words' },
  plan: { activity: 'reading', detail: 'Reading the approved requirements' },
  writeDocument: { activity: 'reading', detail: 'Reading the inputs' },
  fixDocument: { activity: 'reading', detail: 'Reading what to change' },
  checkDocument: { activity: 'checking', detail: 'Comparing with the plan' },
  workInFolder: { activity: 'reading', detail: 'Reading what you said' },
  workOnWeb: { activity: 'reading', detail: 'Reading what you said' },
  answerInChat: { activity: 'thinking', detail: 'Thinking' },
};

const FINISHED_DETAILS: Record<TaskKind, string> = {
  understand: 'Wrote the requirements',
  write: 'Wrote the requirements',
  fix: 'Fixed what QA found',
  revise: 'Changed what you asked for',
  check: 'Checked the requirements',
  plan: 'Made the plan',
  writeDocument: 'Wrote the document',
  fixDocument: 'Changed the document',
  checkDocument: 'Checked the document',
  workInFolder: 'Answered you',
  workOnWeb: 'Answered you',
  answerInChat: 'Answered you',
};

export function describeModelWait(run: RunTask, turn: number): AgentState {
  return addTaskId(
    turn > 1 ? { activity: 'thinking', detail: 'Thinking' } : FIRST_READING[run.taskKind],
    run,
  );
}

export function describeToolUse(run: RunTask, toolName: string): AgentState | undefined {
  const state = TOOL_STATES[toolName];
  return state && addTaskId(state, run);
}

export function describeAction(run: RunTask, { kind }: AskedAction): AgentState | undefined {
  return describeToolUse(run, ACTION_TOOLS[kind]);
}

export function describeFinishedRun(
  run: RunTask,
  outcome: { foundProblems: boolean; isCheckDisputed: boolean },
): AgentState {
  if (outcome.foundProblems) {
    return addTaskId({ activity: 'foundProblems', detail: 'Found problems to fix' }, run);
  }
  if (run.taskKind === 'fix' && outcome.isCheckDisputed) {
    return { activity: 'done', detail: 'Told QA why it disagrees' };
  }
  return addTaskId({ activity: 'done', detail: FINISHED_DETAILS[run.taskKind] }, run);
}

export function describeFailedRun(run: RunTask, reason: RunEndReason): AgentState {
  if (reason === 'stoppedByOwner') return { activity: 'resting', detail: 'Stopped by you' };
  if (reason === 'interrupted') return { activity: 'resting', detail: 'Interrupted' };
  if (reason === 'goalBudget' || reason === 'dayBudget') {
    return { activity: 'resting', detail: 'Stopped at a spending limit' };
  }
  return addTaskId({ activity: 'problem', detail: 'Had a problem' }, run);
}

function addTaskId(state: AgentState, { planTaskId }: RunTask): AgentState {
  return planTaskId ? { ...state, detail: `${state.detail} (${planTaskId})` } : state;
}
