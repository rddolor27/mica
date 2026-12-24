import type { Usage } from '../../../shared/events.ts';
import type { ModelFailure, ModelReply, ModelRequest } from '../../model.ts';
import {
  cleanErrorDetail,
  isRecord,
  isTokenCount,
  type JsonRecord,
  parseJson,
} from '../../providers/shared/answerParts.ts';
import { failAsServerError } from '../../providers/shared/chatFormat.ts';
import type { HarnessConnection, HarnessFacts, SignIn } from '../harness.ts';
import { failAsNotSignedIn } from '../shared/harnessFailures.ts';
import type { ProgramRequest, ProgramResult } from '../shared/runProgram.ts';
import {
  createAnswerForm,
  readToolCalls,
  writeConversation,
  writeInstructions,
} from '../shared/turnText.ts';
import { dropEmptyFields, toStrictForm } from './strictForm.ts';

const ANSWER_FORM_FILE = 'answer-form.json';
const SIGNED_IN_WITH_PLAN = /logged in using chatgpt/i;
const NOT_SIGNED_IN = /not logged in/i;
const PLAN_LIMIT = /hit your (usage limit|spend cap)/i;
const ITEMS_WITHOUT_TOOLS = ['agent_message', 'reasoning', 'error'];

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
  ...OWN_TOOLS.flatMap((tool) => ['--disable', tool]),
  ...setValue('approval_policy', 'never'),
  ...setValue('web_search', 'disabled'),
  ...setValue('project_doc_max_bytes', 0),
];

export const codex: HarnessConnection = {
  signInCheck: ['login', 'status'],
  readSignIn,
  describeTurn,
  readReply,
};

function setValue(name: string, value: string | number): string[] {
  return ['--config', `${name}=${JSON.stringify(value)}`];
}

function readSignIn({ exitCode, output, errorOutput }: ProgramResult): SignIn {
  const text = `${output}\n${errorOutput}`;
  if (NOT_SIGNED_IN.test(text)) return 'nobody';
  if (exitCode !== 0) return 'unknown';
  return SIGNED_IN_WITH_PLAN.test(text) ? 'withPlan' : 'paidPerUse';
}

function describeTurn({ instructions, messages, tools }: ModelRequest): ProgramRequest {
  const answerForm = JSON.stringify(toStrictForm(createAnswerForm(tools)));
  const hasTools = tools.length > 0;
  return {
    arguments: [
      'exec',
      '--json',
      ...OWN_SETTINGS_OFF,
      ...OWN_TOOLS_OFF,
      ...setValue('developer_instructions', writeInstructions(instructions, tools)),
      ...(hasTools ? ['--output-schema', ANSWER_FORM_FILE] : []),
      '-',
    ],
    input: writeConversation(messages),
    files: hasTools ? { [ANSWER_FORM_FILE]: answerForm } : {},
  };
}

function readReply({ output, errorOutput }: ProgramResult, facts: HarnessFacts): ModelReply {
  const events = output.trim().split('\n').map(parseJson).filter(isRecord);
  const items = events.map(({ item }) => item).filter(isRecord);
  const usedTool = items.find(({ type }) => !ITEMS_WITHOUT_TOOLS.includes(String(type)));
  if (usedTool) {
    return failAsServerError(
      `${facts.label} tried to use a tool of its own (${usedTool.type}). Mica does not allow that, so this answer was not used.`,
    );
  }
  const usage = readUsage(events.find(({ type }) => type === 'turn.completed')?.usage);
  const answer = items.findLast(({ type }) => type === 'agent_message')?.text;
  if (!usage || typeof answer !== 'string') return readFailure(events, errorOutput, facts);
  const toolCalls = readToolCalls(dropEmptyFields(parseJson(answer))) ?? [];
  const hasToolCalls = toolCalls.length > 0;
  return {
    ok: true,
    message: { role: 'assistant', text: hasToolCalls ? '' : answer, toolCalls, raw: null },
    endState: hasToolCalls ? 'toolCalls' : 'finished',
    usage,
  };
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
  const message = `${facts.label} did not finish its answer. ${detail}`.trim();
  return { ok: false, kind: PLAN_LIMIT.test(detail) ? 'rateLimited' : 'serverError', message };
}

function readErrorText({ type, message, error }: JsonRecord): string {
  if (type === 'turn.failed' && isRecord(error)) return String(error.message ?? '');
  return type === 'error' ? String(message ?? '') : '';
}
