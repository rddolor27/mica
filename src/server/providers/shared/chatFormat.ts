import { randomUUID } from 'node:crypto';
import type { EndState, ToolCall, Usage } from '../../../shared/events.ts';
import type { Message, ModelFailure, ModelReply, ModelRequest, ToolDescription } from '../../model.ts';
import { isRecord, isRecordList, parseToolArguments, type JsonRecord } from './answerParts.ts';

const END_STATES = new Map<string, EndState>([
  ['stop', 'finished'],
  ['tool_calls', 'toolCalls'],
  ['length', 'cutOff'],
  ['content_filter', 'refused'],
]);

type ChatAnswer = { finishReason: string; message: JsonRecord; text: string; usage: Usage };

type AnswerReader = {
  label: string;
  readUsage(usage: unknown): Usage | null;
  interruptionTexts?: Map<string, string>;
};

export function buildChatParts({ instructions, messages, tools }: ModelRequest) {
  return {
    messages: [{ role: 'system', content: instructions }, ...messages.flatMap(toChatMessages)],
    ...(tools.length > 0 && { tools: tools.map(describeTool) }),
  };
}

export function readChatReply(value: unknown, reader: AnswerReader): ModelReply {
  const { label, interruptionTexts } = reader;
  const answer = readChatAnswer(value, reader);
  if (!answer) return failAsServerError(`${label} sent an answer that this app cannot read.`);
  const { finishReason, message, text, usage } = answer;
  const hasToolCalls = isRecordList(message.tool_calls) && message.tool_calls.length > 0;
  const endState =
    finishReason === 'stop' && hasToolCalls ? 'toolCalls' : END_STATES.get(finishReason);
  if (!endState) {
    return failAsServerError(
      interruptionTexts?.get(finishReason) ??
        `${label} stopped for a reason that this app does not know: ${finishReason}.`,
    );
  }
  const toolCalls = endState === 'toolCalls' ? readToolCalls(message.tool_calls) : [];
  if (!toolCalls) return failAsServerError(`${label} sent a tool call that this app cannot read.`);
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: message },
    endState,
    usage,
  };
}

export function failAsServerError(message: string): ModelFailure {
  return { ok: false, kind: 'serverError', message };
}

function describeTool({ name, description, inputSchema }: ToolDescription) {
  return { type: 'function', function: { name, description, parameters: inputSchema } };
}

function toChatMessages(message: Message): unknown[] {
  switch (message.role) {
    case 'user':
      return [{ role: 'user', content: message.text }];
    case 'assistant':
      return [message.raw];
    case 'toolResults':
      return message.results.map(({ callId, text }) => ({
        role: 'tool',
        tool_call_id: callId,
        content: text,
      }));
  }
}

function readChatAnswer(value: unknown, { readUsage }: AnswerReader): ChatAnswer | null {
  if (!isRecord(value) || !Array.isArray(value.choices)) return null;
  const choice: unknown = value.choices[0];
  const usage = readUsage(value.usage);
  if (!isRecord(choice) || !isRecord(choice.message) || !usage) return null;
  const { finish_reason: finishReason, message } = choice;
  const text = message.content ?? '';
  if (typeof finishReason !== 'string' || typeof text !== 'string') return null;
  return { finishReason, message: giveEachCallItsOwnId(message), text, usage };
}

function giveEachCallItsOwnId(message: JsonRecord): JsonRecord {
  if (!isRecordList(message.tool_calls)) return message;
  const usedIds = new Set<unknown>(['']);
  const toolCalls = message.tool_calls.map((call) => {
    const id = usedIds.has(call.id) ? `call_${randomUUID()}` : call.id;
    usedIds.add(id);
    return { ...call, id };
  });
  return { ...message, tool_calls: toolCalls };
}

function readToolCalls(value: unknown): ToolCall[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const toolCalls: ToolCall[] = [];
  for (const call of value as unknown[]) {
    if (!isRecord(call) || !isRecord(call.function)) return null;
    const { id } = call;
    const { name, arguments: argumentsText } = call.function;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof argumentsText !== 'string') {
      return null;
    }
    toolCalls.push({ id, name, input: parseToolArguments(argumentsText) });
  }
  return toolCalls;
}
