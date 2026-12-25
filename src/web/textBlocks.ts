import { readTextBlocks, type TextBlock } from '../shared/documentText.ts';
import { createElement } from './dom.ts';

type WordsWriter = (text: string) => (HTMLElement | string)[];

export function createTextBlocks(
  text: string,
  writeWords: WordsWriter = (words) => [words],
): HTMLElement[] {
  return readTextBlocks(text).map((block) => createTextBlock(block, writeWords));
}

function createTextBlock(block: TextBlock, writeWords: WordsWriter): HTMLElement {
  switch (block.kind) {
    case 'paragraph':
      return createElement('p', {}, ...writeWords(block.text));
    case 'list':
      return createElement(
        'ul',
        {},
        ...block.items.map((item) => createElement('li', {}, ...writeWords(item))),
      );
    case 'table':
      return createTable(block.header, block.rows, writeWords);
  }
}

function createTable(header: string[], rows: string[][], writeWords: WordsWriter): HTMLElement {
  const createRow = (cellTag: 'th' | 'td', cells: string[]) =>
    createElement('tr', {}, ...cells.map((cell) => createElement(cellTag, {}, ...writeWords(cell))));
  return createElement(
    'div',
    { className: 'document-table' },
    createElement(
      'table',
      {},
      createElement('thead', {}, createRow('th', header)),
      createElement('tbody', {}, ...rows.map((row) => createRow('td', row))),
    ),
  );
}
