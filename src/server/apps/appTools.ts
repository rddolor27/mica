import { canBeFree } from '../../shared/apps.ts';
import type { FilledField } from '../../shared/events.ts';
import { refuse } from '../folderWork/workFolder.ts';
import { isRecord, type JsonRecord, parseJson } from '../providers/shared/answerParts.ts';
import { createAskingTool } from '../soloWork/askingTool.ts';
import { describeAppResult } from '../taskMessage.ts';
import { fail, shortText, succeed, type Tool, type ToolContext, type ToolOutcome } from '../toolParts.ts';
import type { AppKeeper, UsableTool } from './appKeeper.ts';
import { findFormProblem } from './formCheck.ts';
import type { AppFailure } from './mcp/appChannel.ts';

const MAX_LENGTH_WITH_FORMS = 8000;
const MAX_LIST_LENGTH = 12_000;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_FORM_LENGTH = 30_000;
const MAX_TITLES_PER_APP = 40;
const MAX_RESULT_LENGTH = 40_000;
const MAX_SAVED_OUTPUT_LENGTH = 10_000;

export function listAppTools(tools: UsableTool[]): string {
  const withForms = tools.map(describeWholeTool).join('\n\n');
  if (withForms.length <= MAX_LENGTH_WITH_FORMS) return withForms;
  const lines: string[] = [];
  let length = 0;
  for (const { fullName, tool } of tools) {
    const description = tool.description.replace(/\s+/g, ' ').slice(0, MAX_DESCRIPTION_LENGTH);
    const line = `${fullName}: ${tool.title}. ${description}`;
    length += line.length;
    if (length > MAX_LIST_LENGTH) break;
    lines.push(line);
  }
  const leftOutCount = tools.length - lines.length;
  return [
    ...lines,
    ...(leftOutCount > 0
      ? [
          `(${leftOutCount} more tools are left out, because the list is too long. Tell the owner to turn off the tools that they don't need.)`,
        ]
      : []),
  ].join('\n');
}

export function listToolTitles(tools: UsableTool[]): string {
  const appNames = [...new Set(tools.map(({ appName }) => appName))];
  return appNames
    .map((name) => {
      const titles = tools.filter(({ appName }) => appName === name).map(({ tool }) => tool.title);
      const leftOutCount = titles.length - MAX_TITLES_PER_APP;
      const end = leftOutCount > 0 ? `, and ${leftOutCount} more` : '';
      return `${name}: ${titles.slice(0, MAX_TITLES_PER_APP).join(', ')}${end}`;
    })
    .join('\n');
}

export function createAppTools(keeper: AppKeeper, canAskOwner: boolean): Tool[] {
  const readAppTool: Tool = {
    name: 'read_app_tool',
    description:
      'Read the whole description and the input form of one tool in your list of app tools. Use it before the first use of a tool whose form you have not seen.',
    inputSchema: {
      type: 'object',
      properties: { tool: toolName },
      required: ['tool'],
      additionalProperties: false,
    },
    execute(input, context) {
      const { tool: fullName } = input as { tool: string };
      const usable = findTool(fullName, context);
      return usable ? succeed(describeWholeTool(usable)) : fail(describeMissingTool(fullName));
    },
  };

  const useAppTool = createAskingTool(
    {
      name: 'use_app_tool',
      description:
        'Use one tool of an app that the owner connected, such as their email, their calendar or a database. Returns what the app answers. The owner may see the exact input first and can say no.',
      inputSchema: {
        type: 'object',
        properties: {
          tool: toolName,
          input: {
            type: 'string',
            maxLength: 200_000,
            description:
              'The input as JSON text that fits the form of the tool, such as {"query": "invoice"}. Write {} when the tool needs nothing.',
          },
          reason: shortText('What this does and why, in one plain sentence for the owner.'),
        },
        required: ['tool', 'input', 'reason'],
        additionalProperties: false,
      },
    },
    async (input, context) => {
      const { tool: fullName, input: inputText, reason } = input as {
        tool: string;
        input: string;
        reason: string;
      };
      const usable = findTool(fullName, context);
      if (!usable) return refuse(describeMissingTool(fullName));
      const toolInput = inputText.trim() === '' ? {} : parseJson(inputText);
      if (!isRecord(toolInput)) {
        return refuse('Not done. The input is not one JSON object, such as {"query": "invoice"}.');
      }
      const { appName, tool } = usable;
      const problem = findFormProblem(readForm(usable), toolInput);
      if (problem) return refuse(`Not done. ${problem} ${describeForm(usable)}`);
      const { name, title, onlyReads, destroys, use } = tool;
      const isAllowedHere = context.goal.soloWork?.allowedAppTools.includes(fullName) ?? false;
      return {
        ok: true,
        isFree: use === 'free' || (isAllowedHere && canBeFree(tool)),
        action: {
          kind: 'useApp',
          appName,
          toolName: name,
          title,
          onlyReads,
          destroys,
          fields: listFields(toolInput),
          reason,
        },
        carryOut: () => callTool(usable, toolInput, context),
      };
    },
  );

  return [readAppTool, useAppTool];

  function findTool(fullName: string, { goal }: ToolContext): UsableTool | undefined {
    return keeper
      .listUsableTools(goal.soloWork?.folder ?? null, canAskOwner)
      .find((usable) => usable.fullName === fullName);
  }

  async function callTool(
    usable: UsableTool,
    input: JsonRecord,
    { signal, record }: ToolContext,
  ): Promise<ToolOutcome> {
    const { appName, tool } = usable;
    const outcome = await keeper.callTool(usable, input, signal);
    const problem = outcome.ok ? null : describeFailure(outcome);
    const text = outcome.ok ? outcome.text : '';
    const hasFailed = outcome.ok && outcome.hasFailed;
    record({
      type: 'app.used',
      data: {
        appName,
        title: tool.title,
        input: JSON.stringify(input),
        output: cutText(text, MAX_SAVED_OUTPUT_LENGTH),
        problem: hasFailed ? 'The app says that it did not work.' : problem,
      },
    });
    if (problem !== null) return fail(problem);
    const result = describeAppResult(`${appName}, ${tool.title}`, cutText(text, MAX_RESULT_LENGTH));
    return hasFailed ? fail(`The app says that it did not work.\n${result}`) : succeed(result);
  }
}

const toolName = {
  type: 'string',
  minLength: 1,
  description: 'The full name of the tool in the list, such as mcp__calendar__list_events.',
} as const;

function describeWholeTool(usable: UsableTool): string {
  const { title, description } = usable.tool;
  return [`${usable.fullName}: ${title}. ${description}`.trimEnd(), describeForm(usable)].join('\n');
}

function describeForm({ tool }: UsableTool): string {
  return `Its input form: ${cutText(tool.form, MAX_FORM_LENGTH)}`;
}

function describeMissingTool(fullName: string): string {
  return `There is no app tool ${fullName} that you can use now. The owner may have turned it off. Take one from your list, or go on without it.`;
}

function readForm({ tool }: UsableTool): JsonRecord {
  const form = parseJson(tool.form);
  return isRecord(form) ? form : {};
}

function listFields(input: JsonRecord): FilledField[] {
  return Object.entries(input).map(([label, value]) => ({
    label,
    text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
  }));
}

function describeFailure({ kind, message }: AppFailure): string {
  if (kind === 'refused' || kind === 'needsSignIn') return `Not done. ${message}`;
  return `No result. ${message} Nobody knows if the app did the work. Look first before you do it again.`;
}

function cutText(text: string, maxLength: number): string {
  return text.length <= maxLength
    ? text
    : `${text.slice(0, maxLength).toWellFormed()}\n(Only the first ${maxLength} of ${text.length} characters are here. Ask the tool for a smaller part if you need the rest.)`;
}
