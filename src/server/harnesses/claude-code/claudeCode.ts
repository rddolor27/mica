import type { Usage } from '../../../shared/events.ts';
import type { PlanWindowState } from '../../../shared/planLimits.ts';
import type {
  ModelErrorKind,
  ModelFailure,
  ModelReply,
  ModelRequest,
  WebSearchReply,
  WebSearchRequest,
} from '../../model.ts';
import { readClaudeUsage } from '../../providers/claude/claudeUsage.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  type JsonRecord,
  parseJson,
} from '../../providers/shared/answerParts.ts';
import { failAsServerError } from '../../providers/shared/chatFormat.ts';
import { isAtLeast } from '../../versions.ts';
import type { HarnessConnection, HarnessFacts, OfferedModel, SignIn } from '../harness.ts';
import { failAsNotSignedIn } from '../shared/harnessFailures.ts';
import type { ProgramResult } from '../../programs.ts';
import { readRoundedPercent, readUnixTime } from '../shared/planNumbers.ts';
import type { ProgramRequest } from '../shared/runProgram.ts';
import { citeFoundPages, writeSearchInstructions } from '../shared/searchText.ts';
import {
  createAnswerForm,
  readToolCalls,
  writeConversation,
  writeInstructions,
} from '../shared/turnText.ts';

const EFFORT = 'medium';
const SEARCH_EFFORT = 'low';
const SEARCH_TOOL = 'WebSearch';
const WAY_TO_ANSWER = 'You answer by calling `StructuredOutput`, the only tool you have.';
const INSTRUCTIONS_FILE = 'instructions.md';
const OWN_SETTINGS_OFF = [
  '--setting-sources',
  '',
  '--strict-mcp-config',
  '--disable-slash-commands',
  '--no-session-persistence',
];
const ONE_FIELD = { minProperties: 1, maxProperties: 1 };
const NOT_SIGNED_IN = /not logged in|\/login/i;
const PROGRAM_VERSION = /\d+(\.\d+)+/;

const PLAN_WINDOW_MINUTES = new Map<unknown, number>([
  ['five_hour', 300],
  ['seven_day', 10_080],
]);

const ERROR_KINDS = new Map<unknown, ModelErrorKind>([
  [400, 'badRequest'],
  [404, 'badRequest'],
  [413, 'tooLong'],
  [429, 'rateLimited'],
]);

type FinishedTurn = { ok: true; turn: JsonRecord };

export const claudeCode: HarnessConnection = {
  signInCheck: ['auth', 'status', '--json'],
  readSignIn,
  describeTurn,
  readReply,
  readAnswerPiece,
  modelList: {
    request: { arguments: ['--version'], input: '' },
    readModels: listModelVersions,
    nameModel,
  },
  planLimits: { readWindows: readPlanWindows },
  webSearch: { describeSearch, readReply: readSearchReply },
};

function listModelVersions(
  { output }: ProgramResult,
  { modelVersions = [] }: HarnessFacts,
): OfferedModel[] {
  const programVersion = PROGRAM_VERSION.exec(output)?.[0];
  if (!programVersion) return [];
  return modelVersions.map(({ name, description, minProgramVersion }) => ({
    name,
    description,
    isRecommended: false,
    needsUpdate:
      minProgramVersion !== undefined && !isAtLeast(programVersion, minProgramVersion),
  }));
}

function nameModel(name: string): string {
  return name
    .replace(/^claude-([a-z])/, (_, letter: string) => letter.toUpperCase())
    .replace('-', ' ')
    .replaceAll('-', '.');
}

function readSignIn({ output }: ProgramResult): SignIn {
  const status = parseJson(output);
  if (!isRecord(status) || typeof status.loggedIn !== 'boolean') return 'unknown';
  if (!status.loggedIn) return 'nobody';
  return status.authMethod === 'claude.ai' ? 'withPlan' : 'paidPerUse';
}

function describeTurn({
  model,
  instructions,
  messages,
  tools,
  showAnswerSoFar,
}: ModelRequest): ProgramRequest {
  const answerForm = { ...createAnswerForm(tools), ...ONE_FIELD };
  return {
    arguments: [
      ...describeCall(model.providerModelId, EFFORT),
      '--tools',
      '',
      ...(showAnswerSoFar ? ['--include-partial-messages'] : []),
      ...(tools.length > 0 ? ['--json-schema', JSON.stringify(answerForm)] : []),
    ],
    input: [writeConversation(messages), ...(tools.length > 0 ? [WAY_TO_ANSWER] : [])].join('\n\n'),
    files: { [INSTRUCTIONS_FILE]: writeInstructions(instructions, tools, WAY_TO_ANSWER) },
  };
}

function describeSearch(request: WebSearchRequest): ProgramRequest {
  const { model, instructions, question, maxSearches } = request;
  return {
    arguments: [
      ...describeCall(model.providerModelId, SEARCH_EFFORT),
      '--tools',
      SEARCH_TOOL,
      '--allowedTools',
      SEARCH_TOOL,
    ],
    input: question,
    files: { [INSTRUCTIONS_FILE]: writeSearchInstructions(instructions, maxSearches) },
  };
}

function describeCall(modelName: string, effort: string): string[] {
  return [
    '--print',
    '--model',
    modelName,
    '--effort',
    effort,
    '--system-prompt-file',
    INSTRUCTIONS_FILE,
    '--output-format',
    'stream-json',
    '--verbose',
    ...OWN_SETTINGS_OFF,
  ];
}

function readReply(result: ProgramResult, facts: HarnessFacts): ModelReply {
  const finished = readFinishedTurn(readEvents(result), result, facts);
  if (!finished.ok) return finished;
  const { turn } = finished;
  const usage = readTurnUsage(turn);
  if (!usage) return failAsUnreadable(facts, result);
  const toolCalls = readToolCalls(turn.structured_output) ?? [];
  const text = toolCalls.length > 0 ? '' : String(turn.result ?? '');
  const endState = toolCalls.length > 0 ? 'toolCalls' : 'finished';
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: null },
    endState: turn.stop_reason === 'refusal' ? 'refused' : endState,
    usage,
  };
}

function readAnswerPiece(line: string): string {
  const message = parseJson(line);
  const event = isRecord(message) && message.type === 'stream_event' ? message.event : null;
  const delta = isRecord(event) ? event.delta : null;
  const piece = isRecord(delta) ? (delta.text ?? delta.partial_json) : null;
  return typeof piece === 'string' ? piece : '';
}

function readSearchReply(result: ProgramResult, facts: HarnessFacts): WebSearchReply {
  const events = readEvents(result);
  const finished = readFinishedTurn(events, result, facts);
  if (!finished.ok) return finished;
  const usage = readTurnUsage(finished.turn);
  if (!usage) return failAsUnreadable(facts, result);
  const searches = events.map(({ tool_use_result: found }) => found).filter(isRecord);
  return {
    ok: true,
    ...citeFoundPages(String(finished.turn.result ?? ''), searches.flatMap(listFoundPages)),
    problem: finished.turn.stop_reason === 'refusal' ? `${facts.label} refused to answer.` : null,
    searchCount: searches.length,
    usage,
  };
}

function readTurnUsage({ modelUsage, usage }: JsonRecord): Usage | null {
  const usages = isRecord(modelUsage) ? Object.values(modelUsage).map(readModelUsage) : [];
  const [first, ...others] = usages.filter((found) => found !== null);
  const isComplete = first !== undefined && others.length + 1 === usages.length;
  return isComplete ? others.reduce(addUsage, first) : readClaudeUsage(usage);
}

function readModelUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const { inputTokens, outputTokens } = usage;
  const cachedInputTokens = usage.cacheReadInputTokens;
  const cacheWriteTokens = usage.cacheCreationInputTokens;
  return isTokenCount(inputTokens) &&
    isTokenCount(cachedInputTokens) &&
    isTokenCount(cacheWriteTokens) &&
    isTokenCount(outputTokens)
    ? { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens }
    : null;
}

function addUsage(total: Usage, usage: Usage): Usage {
  return {
    inputTokens: total.inputTokens + usage.inputTokens,
    cachedInputTokens: total.cachedInputTokens + usage.cachedInputTokens,
    cacheWriteTokens: total.cacheWriteTokens + usage.cacheWriteTokens,
    outputTokens: total.outputTokens + usage.outputTokens,
  };
}

function listFoundPages({ results }: JsonRecord): JsonRecord[] {
  const pageLists = Array.isArray(results) ? results.filter(isRecord) : [];
  return pageLists.flatMap(({ content }) => (isRecordList(content) ? content : []));
}

function readEvents({ output }: ProgramResult): JsonRecord[] {
  return output.trim().split('\n').map(parseJson).filter(isRecord);
}

function readPlanWindows(result: ProgramResult): PlanWindowState[] {
  const newestByMinutes = new Map(
    readEvents(result).flatMap(({ rate_limit_info: limit }): [number, PlanWindowState][] => {
      const lengthMinutes = isRecord(limit) && PLAN_WINDOW_MINUTES.get(limit.rateLimitType);
      return lengthMinutes ? [[lengthMinutes, readPlanWindow(limit, lengthMinutes)]] : [];
    }),
  );
  return [...newestByMinutes.values()];
}

function readPlanWindow(limit: JsonRecord, lengthMinutes: number): PlanWindowState {
  const { status, utilization, resetsAt } = limit;
  return {
    lengthMinutes,
    usedPercent: typeof utilization === 'number' ? readRoundedPercent(utilization * 100) : null,
    isUsedUp: typeof status === 'string' ? status === 'rejected' : null,
    startsAgainAt: readUnixTime(resetsAt),
  };
}

function readFinishedTurn(
  events: JsonRecord[],
  result: ProgramResult,
  facts: HarnessFacts,
): FinishedTurn | ModelFailure {
  const turn = events.findLast(({ type }) => type === 'result');
  if (!turn) return failAsUnreadable(facts, result);
  if (turn.subtype === 'success' && turn.is_error === false) return { ok: true, turn };
  const detail = cleanErrorDetail(String(turn.result ?? describeEnd(turn.subtype)));
  if (NOT_SIGNED_IN.test(detail)) return failAsNotSignedIn(facts);
  const kind = ERROR_KINDS.get(turn.api_error_status) ?? 'serverError';
  return { ok: false, kind, message: `${facts.label} did not finish its answer. ${detail}` };
}

function describeEnd(subtype: unknown): string {
  return subtype === 'error_max_structured_output_retries'
    ? 'It could not put the answer in the form that this step needs. Try again.'
    : String(subtype);
}

function failAsUnreadable({ label }: HarnessFacts, { errorOutput }: ProgramResult): ModelFailure {
  const detail = cleanErrorDetail(errorOutput.trim());
  return failAsServerError(`${label} sent an answer that this app cannot read. ${detail}`.trim());
}
