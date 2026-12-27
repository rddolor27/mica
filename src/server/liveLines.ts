import type { ModelRequest } from './model.ts';

export type LineReader = (line: string) => void;

export function createLineReader(readLine: LineReader): (text: string) => void {
  let unfinishedLine = '';
  return (text) => {
    const lines = (unfinishedLine + text).split('\n');
    unfinishedLine = lines.pop() ?? '';
    for (const line of lines) readLine(line);
  };
}

export function followAnswer(
  { showAnswerSoFar }: ModelRequest,
  readPiece: ((line: string) => string) | undefined,
  readText = (pieces: string) => pieces,
): LineReader | undefined {
  if (!showAnswerSoFar || !readPiece) return undefined;
  let pieces = '';
  return (line) => {
    const piece = readPiece(line);
    if (piece === '') return;
    pieces += piece;
    const answerSoFar = readText(pieces);
    if (answerSoFar !== '') showAnswerSoFar(answerSoFar);
  };
}
