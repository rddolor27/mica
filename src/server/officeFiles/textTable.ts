export function writeTextTable(rows: string[][]): string[] {
  const [firstRow, ...otherRows] = rows.map((row) => row.map(writeCell));
  if (!firstRow) return [];
  return [firstRow, firstRow.map(() => '---'), ...otherRows].map((row) => `| ${row.join(' | ')} |`);
}

function writeCell(text: string): string {
  return text.trim().replaceAll('|', '\\|').replaceAll('\n', '<br>');
}
