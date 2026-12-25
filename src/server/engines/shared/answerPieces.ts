import {
  isRecord,
  isRecordList,
  parseJson,
  type JsonRecord,
} from '../../providers/shared/answerParts.ts';
import type { LocalResponse } from './localHttp.ts';

const PIECE_PREFIX = 'data:';

type JoinedCall = { id: unknown; type: 'function'; function: { name: string; arguments: string } };

export function joinAnswerPieces(text: string): LocalResponse {
  const pieces = readPieces(text);
  const failure = pieces.find(({ error }) => isRecord(error));
  if (failure) return { status: 500, value: failure };

  const choices = pieces.flatMap((piece) => (isRecordList(piece.choices) ? piece.choices : []));
  const deltas = choices.flatMap(({ delta }) => (isRecord(delta) ? [delta] : []));
  const reasoning = joinTexts(deltas, 'reasoning_content');
  const toolCalls = joinToolCalls(deltas);
  const message = {
    role: 'assistant',
    content: joinTexts(deltas, 'content'),
    ...(reasoning && { reasoning_content: reasoning }),
    ...(toolCalls.length > 0 && { tool_calls: toolCalls }),
  };
  const lastChoice = choices.findLast(({ finish_reason: finishReason }) => finishReason);
  return {
    status: 200,
    value: {
      choices: [{ message, finish_reason: lastChoice?.finish_reason }],
      usage: pieces.findLast(({ usage }) => isRecord(usage))?.usage,
    },
  };
}

export function readTextInPiece(line: string): string {
  return readPieces(line)
    .flatMap(({ choices }) => (isRecordList(choices) ? choices : []))
    .map(({ delta }) => (isRecord(delta) ? readText(delta.content) : ''))
    .join('');
}

function readPieces(text: string): JsonRecord[] {
  return text
    .split('\n')
    .filter((line) => line.startsWith(PIECE_PREFIX))
    .map((line) => parseJson(line.slice(PIECE_PREFIX.length)))
    .filter(isRecord);
}

function joinTexts(parts: JsonRecord[], key: string): string {
  return parts.map((part) => readText(part[key])).join('');
}

function joinToolCalls(deltas: JsonRecord[]): JoinedCall[] {
  const calls = new Map<unknown, JoinedCall>();
  for (const { tool_calls: callParts } of deltas) {
    if (!isRecordList(callParts)) continue;
    for (const { index, id, function: part } of callParts) {
      const call = calls.get(index) ?? {
        id,
        type: 'function',
        function: { name: '', arguments: '' },
      };
      calls.set(index, call);
      if (!isRecord(part)) continue;
      call.function.name += readText(part.name);
      call.function.arguments += readText(part.arguments);
    }
  }
  return [...calls.values()];
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
