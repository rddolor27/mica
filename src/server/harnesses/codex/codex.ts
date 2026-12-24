import type { Usage } from '../../../shared/events.ts';
import type { PlanWindowState } from '../../../shared/planLimits.ts';
import type {
  ModelFailure,
  ModelReply,
  ModelRequest,
  WebSearchReply,
  WebSearchRequest,
} from '../../model.ts';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
  type JsonRecord,
  parseJson,
} from '../../providers/shared/answerParts.ts';
import { failAsServerError } from '../../providers/shared/chatFormat.ts';
import type { HarnessConnection, HarnessFacts, OfferedModel, SignIn } from '../harness.ts';
import { failAsNotSetUp, failAsNotSignedIn } from '../shared/harnessFailures.ts';
import type { ProgramResult } from '../../programs.ts';
import { isPositiveNumber, readRoundedPercent, readUnixTime } from '../shared/planNumbers.ts';
import type { ProgramRequest } from '../shared/runProgram.ts';
import { citeFoundPages, writeSearchInstructions } from '../shared/searchText.ts';
import {
  createAnswerForm,
  readToolCalls,
  writeConversation,
  writeInstructions,
} from '../shared/turnText.ts';
import { dropEmptyFields, toStrictForm } from './strictForm.ts';

const ANSWER_FORM_FILE = 'answer-form.json';
const SEARCH_EFFORT = 'low';
const RECOMMENDED_MODEL = 'recommended';
const WAY_TO_ANSWER = 'Your answer is structured output.';
const SIGNED_IN_WITH_PLAN = /logged in using chatgpt/i;
const NOT_SIGNED_IN = /not logged in/i;
const PLAN_LIMIT = /hit your (usage limit|spend cap)/i;
const MODEL_NOT_OFFERED = /model is not supported when using codex/i;
const HARMLESS_ITEMS = ['agent_message', 'reasoning', 'error'];
const TOOLS_WITHOUT_ACCESS = ['exec', 'wait'];

const OWN_SETTINGS_OFF = [
  '--ephemeral',
  '--ignore-user-config',
  '--ignore-rules',
  '--skip-git-repo-check',
];

const OWN_TOOLS = [
  'shell_tool',
  'view_image',
  'apps',
  'plugins',
  'hooks',
  'multi_agent',
  'browser_use',
  'computer_use',
  'image_generation',
];

const OWN_TOOLS_OFF = [
  '--sandbox',
  'read-only',
  '--no-subagents',
  ...OWN_TOOLS.flatMap((tool) => ['--disable', tool]),
  ...setValue('approval_policy', 'never'),
  ...setValue('project_doc_max_bytes', 0),
];

const SERVER_QUESTION_ID = 2;

const SERVER_GREETING = [
  {
    id: 1,
    method: 'initialize',
    params: { clientInfo: { name: 'local_app', title: 'Local app', version: '1' } },
  },
  { method: 'initialized' },
];

type FinishedTurn = { ok: true; answer: string; items: JsonRecord[]; usage: Usage };

export const codex: HarnessConnection = {
  signInCheck: ['login', 'status'],
  readSignIn,
  describeTurn,
  readReply,
  modelList: {
    request: askServer('model/list', { limit: 100 }),
    readModels: readOfferedModels,
    nameModel,
  },
  planLimits: {
    request: askServer('account/rateLimits/read', { excludeResetCreditDetails: true }),
    readWindows: readPlanWindows,
  },
  webSearch: { describeSearch, readReply: readSearchReply },
};

function askServer(method: string, params: JsonRecord): ProgramRequest {
  const calls = [...SERVER_GREETING, { id: SERVER_QUESTION_ID, method, params }];
  return {
    arguments: ['app-server'],
    input: calls.map((call) => `${JSON.stringify(call)}\n`).join(''),
    isAnswered: (output) => findServerAnswer(output) !== undefined,
  };
}

function findServerAnswer(output: string): JsonRecord | undefined {
  return readJsonLines(output).find(({ id }) => id === SERVER_QUESTION_ID);
}

function readPlanWindows({ output }: ProgramResult): PlanWindowState[] {
  const answer = findServerAnswer(output)?.result;
  const limits = isRecord(answer) && isRecord(answer.rateLimits) ? answer.rateLimits : {};
  return [limits.primary, limits.secondary].filter(isRecord).map((window) => {
    const usedPercent = readRoundedPercent(window.usedPercent);
    return {
      lengthMinutes: isPositiveNumber(window.windowDurationMins) ? window.windowDurationMins : null,
      usedPercent,
      isUsedUp: usedPercent === null ? null : usedPercent >= 100,
      startsAgainAt: readUnixTime(window.resetsAt),
    };
  });
}

function readOfferedModels({ output }: ProgramResult): OfferedModel[] {
  const list = findServerAnswer(output)?.result;
  const rows = isRecord(list) && isRecordList(list.data) ? list.data : [];
  return rows.flatMap(({ model, description, hidden, isDefault }) =>
    typeof model === 'string' && model !== '' && hidden !== true
      ? [
          {
            name: model,
            description: String(description ?? ''),
            isRecommended: isDefault === true,
            needsUpdate: false,
          },
        ]
      : [],
  );
}

function nameModel(name: string): string {
  return name
    .replace(/^gpt-/, 'GPT-')
    .replace(/-([a-z])/g, (_, letter: string) => ` ${letter.toUpperCase()}`);
}

function setValue(name: string, value: string | number): string[] {
  return ['--config', `${name}=${JSON.stringify(value)}`];
}

function readSignIn({ exitCode, output, errorOutput }: ProgramResult): SignIn {
  const text = `${output}\n${errorOutput}`;
  if (NOT_SIGNED_IN.test(text)) return 'nobody';
  if (exitCode !== 0) return 'unknown';
  return SIGNED_IN_WITH_PLAN.test(text) ? 'withPlan' : 'paidPerUse';
}

function describeTurn({ model, instructions, messages, tools }: ModelRequest): ProgramRequest {
  const answerForm = JSON.stringify(toStrictForm(createAnswerForm(tools)));
  const hasTools = tools.length > 0;
  return {
    arguments: [
      ...describeCall(
        model.providerModelId,
        writeInstructions(instructions, tools, WAY_TO_ANSWER),
      ),
      '--web-search',
      'disabled',
      ...(hasTools ? ['--output-schema', ANSWER_FORM_FILE] : []),
      '-',
    ],
    input: writeConversation(messages),
    files: hasTools ? { [ANSWER_FORM_FILE]: answerForm } : {},
  };
}

function describeSearch(request: WebSearchRequest): ProgramRequest {
  const { model, instructions, question, maxSearches } = request;
  return {
    arguments: [
      ...describeCall(model.providerModelId, writeSearchInstructions(instructions, maxSearches)),
      '--web-search',
      'live',
      '--effort',
      SEARCH_EFFORT,
      '-',
    ],
    input: question,
  };
}

function describeCall(modelName: string, instructions: string): string[] {
  return [
    'exec',
    '--json',
    ...(modelName === RECOMMENDED_MODEL ? [] : [`--model=${modelName}`]),
    ...OWN_SETTINGS_OFF,
    ...OWN_TOOLS_OFF,
    ...setValue('developer_instructions', instructions),
  ];
}

function readReply(result: ProgramResult, facts: HarnessFacts): ModelReply {
  const turn = readFinishedTurn(result, facts, HARMLESS_ITEMS);
  if (!turn.ok) return turn;
  const { answer, usage } = turn;
  const toolCalls = readToolCalls(dropEmptyFields(parseJson(answer))) ?? [];
  const hasToolCalls = toolCalls.length > 0;
  return {
    ok: true,
    message: { role: 'assistant', text: hasToolCalls ? '' : answer, toolCalls, raw: null },
    endState: hasToolCalls ? 'toolCalls' : 'finished',
    usage,
  };
}

function readSearchReply(result: ProgramResult, facts: HarnessFacts): WebSearchReply {
  const turn = readFinishedTurn(result, facts, [...HARMLESS_ITEMS, 'web_search']);
  if (!turn.ok) return turn;
  const { answer, items, usage } = turn;
  const searches = items.flatMap(({ type, results }) =>
    type === 'web_search' && isRecordList(results) ? [results] : [],
  );
  return {
    ok: true,
    ...citeFoundPages(answer, searches.flat()),
    problem: null,
    searchCount: searches.length,
    usage,
  };
}

function readFinishedTurn(
  { output, errorOutput }: ProgramResult,
  facts: HarnessFacts,
  allowedItems: string[],
): FinishedTurn | ModelFailure {
  const events = readJsonLines(output);
  const items = events.map(({ item }) => item).filter(isRecord);
  const usedTool = items.find(
    ({ type, tool }) =>
      !allowedItems.includes(String(type)) &&
      !(type === 'tool_call' && TOOLS_WITHOUT_ACCESS.includes(String(tool))),
  );
  if (usedTool) {
    return failAsServerError(
      `${facts.label} tried to use a tool of its own (${usedTool.type}). Mica does not allow that, so this answer was not used.`,
    );
  }
  const usage = readUsage(events.find(({ type }) => type === 'turn.completed')?.usage);
  const answer = items.findLast(({ type }) => type === 'agent_message')?.text;
  if (!usage || typeof answer !== 'string') return readFailure(events, errorOutput, facts);
  return { ok: true, answer, items, usage };
}

function readJsonLines(output: string): JsonRecord[] {
  return output.trim().split('\n').map(parseJson).filter(isRecord);
}

function readUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const { input_tokens: allInputTokens, output_tokens: outputTokens } = usage;
  const cachedInputTokens = usage.cached_input_tokens ?? 0;
  const cacheWriteTokens = usage.cache_write_input_tokens ?? 0;
  if (
    !isTokenCount(allInputTokens) ||
    !isTokenCount(outputTokens) ||
    !isTokenCount(cachedInputTokens) ||
    !isTokenCount(cacheWriteTokens)
  ) {
    return null;
  }
  const inputTokens = Math.max(0, allInputTokens - cachedInputTokens - cacheWriteTokens);
  return { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens };
}

function readFailure(
  events: JsonRecord[],
  errorOutput: string,
  facts: HarnessFacts,
): ModelFailure {
  const detail = cleanErrorDetail(events.map(readErrorText).findLast(Boolean) ?? errorOutput.trim());
  if (NOT_SIGNED_IN.test(detail)) return failAsNotSignedIn(facts);
  if (MODEL_NOT_OFFERED.test(detail)) {
    return failAsNotSetUp(`${detail} Choose another model in Settings.`);
  }
  const message = `${facts.label} did not finish its answer. ${detail}`.trim();
  return { ok: false, kind: PLAN_LIMIT.test(detail) ? 'rateLimited' : 'serverError', message };
}

function readErrorText({ type, message, error }: JsonRecord): string {
  if (type === 'turn.failed' && isRecord(error)) return String(error.message ?? '');
  return type === 'error' ? String(message ?? '') : '';
}
