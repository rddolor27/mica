import { createElement } from '../dom.ts';
import { createTextBlocks } from '../textBlocks.ts';

const CODE_FENCE = /^\s*```/;
const OTHER_LIST_MARK = /^\s*[*+•]\s+/;
const HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const MARKED_WORDS = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/;

type AnswerPart = { kind: 'text' | 'heading' | 'code'; lines: string[] };

export function createAnswerText(answer: string): HTMLElement {
  return createElement(
    'div',
    { className: 'document-text' },
    ...splitIntoParts(answer).flatMap(createPart),
  );
}

function splitIntoParts(answer: string): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let isInCode = false;
  for (const line of answer.split('\n')) {
    if (CODE_FENCE.test(line)) {
      isInCode = !isInCode;
      if (isInCode) parts.push({ kind: 'code', lines: [] });
      continue;
    }
    const heading = isInCode ? null : HEADING.exec(line);
    if (heading?.[1]) {
      parts.push({ kind: 'heading', lines: [heading[1]] });
      continue;
    }
    const kind = isInCode ? 'code' : 'text';
    const last = parts.at(-1);
    if (last?.kind === kind) last.lines.push(line);
    else parts.push({ kind, lines: [line] });
  }
  return parts;
}

function createPart({ kind, lines }: AnswerPart): HTMLElement[] {
  switch (kind) {
    case 'heading':
      return [createElement('h3', {}, ...writeMarkedWords(lines.join(' ')))];
    case 'code':
      return [createElement('pre', { className: 'code-box', textContent: lines.join('\n') })];
    case 'text':
      return createTextBlocks(
        lines.map((line) => line.replace(OTHER_LIST_MARK, '- ')).join('\n'),
        writeMarkedWords,
      );
  }
}

function writeMarkedWords(text: string): (HTMLElement | string)[] {
  return text.split(MARKED_WORDS).map((words) => {
    if (words.length > 4 && words.startsWith('**')) {
      return createElement('strong', { textContent: words.slice(2, -2) });
    }
    return words.length > 2 && words.startsWith('`')
      ? createElement('code', { textContent: words.slice(1, -1) })
      : words;
  });
}
