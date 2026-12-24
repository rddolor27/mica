const LIST_ITEM_START = '- ';
const TABLE_ROW = /^\|.*\|$/;
const TABLE_DIVIDER = /^\|(?:\s*:?-+:?\s*\|)+$/;
const CELL_BORDER = /(?<!\\)\|/;

export type TextBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; header: string[]; rows: string[][] };

export function readTextBlocks(text: string): TextBlock[] {
  const lines = text.split('\n').map((line) => line.trim());
  const blocks: TextBlock[] = [];
  for (const [index, line] of lines.entries()) {
    const last = blocks.at(-1);
    const isAfterGap = lines[index - 1] === '';
    if (line === '') continue;
    if (line.startsWith(LIST_ITEM_START)) {
      const item = line.slice(LIST_ITEM_START.length);
      if (last?.kind === 'list') last.items.push(item);
      else blocks.push({ kind: 'list', items: [item] });
    } else if (TABLE_ROW.test(line) && TABLE_DIVIDER.test(lines[index + 1] ?? '')) {
      blocks.push({ kind: 'table', header: readCells(line), rows: [] });
    } else if (last?.kind === 'table' && TABLE_ROW.test(line) && !isAfterGap) {
      if (!TABLE_DIVIDER.test(line)) last.rows.push(readRow(line, last.header.length));
    } else {
      blocks.push({ kind: 'paragraph', text: line });
    }
  }
  return blocks;
}

function readCells(line: string): string[] {
  return line
    .slice(1, -1)
    .split(CELL_BORDER)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));
}

function readRow(line: string, columnCount: number): string[] {
  const cells = readCells(line);
  return Array.from({ length: Math.max(columnCount, cells.length) }, (_, index) => cells[index] ?? '');
}
