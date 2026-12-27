import { randomUUID } from 'node:crypto';
import type { ToolCall } from '../../../shared/events.ts';
import type { Message, ToolDescription } from '../../model.ts';
import { isRecord } from '../../providers/shared/answerParts.ts';
import type { ObjectSchema } from '../../schema.ts';

const TOLD_TEXT =
  /"tell_owner"\s*:\s*\{(?:\s*"workGoesOn"\s*:\s*\w+\s*,)?\s*"text"\s*:\s*"((?:[^"\\\p{Cc}]|\\u[\da-f]{4}|\\[^u])*)/giu;

export function createAnswerForm(tools: ToolDescription[]): ObjectSchema {
  return {
    type: 'object',
    properties: Object.fromEntries(tools.map(({ name, inputSchema }) => [name, inputSchema])),
    required: [],
    additionalProperties: false,
  };
}

export function readToolCalls(answer: unknown): ToolCall[] | null {
  if (!isRecord(answer)) return null;
  const toolCalls = Object.entries(answer).map(([name, input]) => ({
    id: `call_${randomUUID()}`,
    name,
    input,
  }));
  return toolCalls.length > 0 ? toolCalls : null;
}

export function readToldText(unfinishedAnswer: string): string {
  const [, text = ''] = [...unfinishedAnswer.matchAll(TOLD_TEXT)].at(-1) ?? [];
  return JSON.parse(`"${text}"`);
}

export function writeInstructions(
  instructions: string,
  tools: ToolDescription[],
  wayToAnswer: string,
): string {
  const [firstTool] = tools;
  if (!firstTool) return instructions;
  return [
    instructions.trimEnd(),
    '## How you answer',
    `You work step by step, and each answer is one step. ${wayToAnswer} It has one field: the name of the step you choose, and in it the input for that step, such as {"${firstTool.name}": {…}}. The app does the step on the computer of the owner and sends you the result. Then you choose the next step.`,
    'All steps in this list work. Their names are fields of your answer and not tools, so calling one directly fails. Give your answer at once, without any text before it.',
    tools.map(({ name, description }) => `- \`${name}\`: ${description}`).join('\n'),
  ].join('\n\n');
}

export function writeConversation(messages: Message[]): string {
  const [first] = messages;
  if (messages.length === 1 && first?.role === 'user') return first.text;
  const toolNames = new Map(
    messages.flatMap((message) =>
      message.role === 'assistant' ? message.toolCalls.map(({ id, name }) => [id, name]) : [],
    ),
  );
  return [
    ...messages.flatMap((message) => writeMessage(message, toolNames)),
    'This is the work so far. Give your next answer now.',
  ].join('\n\n');
}

function writeMessage(message: Message, toolNames: Map<string, string>): string[] {
  switch (message.role) {
    case 'user':
      return [`<message>\n${message.text}\n</message>`];
    case 'assistant':
      return [`<your_answer>\n${writeAnswer(message.toolCalls) || message.text}\n</your_answer>`];
    case 'toolResults':
      return message.results.map(
        ({ callId, succeeded, text }) =>
          `<result tool="${toolNames.get(callId)}" worked="${succeeded ? 'yes' : 'no'}">\n${text}\n</result>`,
      );
  }
}

function writeAnswer(toolCalls: ToolCall[]): string {
  if (toolCalls.length === 0) return '';
  return JSON.stringify(Object.fromEntries(toolCalls.map(({ name, input }) => [name, input])));
}
