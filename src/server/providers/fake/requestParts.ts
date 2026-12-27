import { randomUUID } from 'node:crypto';
import type { Superior } from '../../../shared/agents.ts';
import type { Answer, PlanTask, RequirementsPage, RoleId } from '../../../shared/events.ts';
import type { Message, ModelReply, ModelRequest } from '../../model.ts';

const MAX_SENTENCES = 12;

export const NO_USAGE = {
  inputTokens: 0,
  cachedInputTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
};

export type AnsweredReply = Extract<ModelReply, { ok: true }>;

export type AgentOnTeam = { id: RoleId; team?: string; reportsTo: Superior };

export function offers(request: ModelRequest, toolName: string): boolean {
  return request.tools.some((tool) => tool.name === toolName);
}

export function hasToolResult(request: ModelRequest): boolean {
  return request.messages.some((message) => message.role === 'toolResults');
}

export function isAboutDocument(request: ModelRequest): boolean {
  return readBlocks(request.messages, 'task').length > 0;
}

export function callTool(name: string, input: unknown): AnsweredReply {
  return reply({ endState: 'toolCalls', toolCalls: [{ id: `fake_${randomUUID()}`, name, input }] });
}

export function reply({
  endState,
  text = '',
  toolCalls = [],
}: {
  endState: AnsweredReply['endState'];
  text?: string;
  toolCalls?: { id: string; name: string; input: unknown }[];
}): AnsweredReply {
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: null },
    endState,
    usage: NO_USAGE,
  };
}

export function readTask(request: ModelRequest): PlanTask {
  return JSON.parse(readBlocks(request.messages, 'task').at(-1) ?? '') as PlanTask;
}

export function readPage(messages: Message[]): RequirementsPage {
  return JSON.parse(readBlocks(messages, 'page').at(-1) ?? '') as RequirementsPage;
}

export function readTeam(messages: Message[]): AgentOnTeam[] {
  return JSON.parse(readBlocks(messages, 'team').at(-1) ?? '') as AgentOnTeam[];
}

export function readOwnerWords(messages: Message[]): string {
  return readBlocks(messages, 'owner_words').join('\n');
}

export function readAnswers(messages: Message[]): Answer[] {
  return readBlocks(messages, 'answers').flatMap((block) =>
    [...block.matchAll(/^Q: (.*)\nA: (.*)$/gm)].map(([, question = '', answer = '']) => ({
      question,
      answer: answer === '(no answer)' ? '' : answer,
    })),
  );
}

export function readBlocks(messages: Message[], tag: string): string[] {
  const pattern = new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`, 'g');
  return messages
    .flatMap((message) => {
      if (message.role === 'user') return [message.text];
      if (message.role === 'toolResults') return message.results.map((result) => result.text);
      return [];
    })
    .flatMap((text) => [...text.matchAll(pattern)].map((match) => match[1] ?? ''));
}

export function splitIntoSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim().slice(0, 500))
    .filter((sentence) => sentence !== '')
    .slice(0, MAX_SENTENCES);
}

export function describeProof(sentence: string): string {
  const words = sentence.split(/\s+/);
  const start = words.slice(0, 12).join(' ');
  return `You can see this happen: ${start}${words.length > 12 ? '...' : ''}`;
}

export function removeFullStop(text: string): string {
  return text.replace(/\.$/, '');
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
