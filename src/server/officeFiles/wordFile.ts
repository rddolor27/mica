import { readFileSync } from 'node:fs';
import { readTextBlocks, type TextBlock } from '../../shared/documentText.ts';
import type { TaskDocument } from '../../shared/events.ts';
import { packArchive } from './archive.ts';
import { writeXmlText } from './xml.ts';

const XML_START = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WORD_NAMES = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TEXT_WIDTH_TWIPS = 9026;
const LONGEST_FILE_NAME = 80;

const FIXED_PARTS = [
  '[Content_Types].xml',
  '_rels/.rels',
  'word/_rels/document.xml.rels',
  'word/styles.xml',
  'word/numbering.xml',
  'word/settings.xml',
].map((name) => ({
  name,
  text: readFileSync(new URL(`emptyWordFile/${name}`, import.meta.url), 'utf8'),
}));

export function writeWordFile(taskDocument: TaskDocument, savedAt: Date): Buffer {
  return packArchive([
    ...FIXED_PARTS,
    { name: 'docProps/core.xml', text: writeProperties(taskDocument.title, savedAt) },
    { name: 'word/document.xml', text: writePage(taskDocument) },
  ]);
}

export function nameWordFile(title: string): string {
  const name = title
    .slice(0, LONGEST_FILE_NAME)
    .replace(/[<>:"/\\|?*\p{Control}\p{Surrogate}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  return `${name || 'Document'}.docx`;
}

function writeProperties(title: string, savedAt: Date): string {
  const time = `${savedAt.toISOString().slice(0, 19)}Z`;
  return `${XML_START}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${writeXmlText(title)}</dc:title><dc:creator>Mica</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${time}</dcterms:created></cp:coreProperties>`;
}

function writePage({ title, summary, sections, openPoints }: TaskDocument): string {
  const body = [
    writeParagraph(title, 'Title'),
    writeParagraph(summary),
    ...sections.flatMap(({ heading, text }) => [
      writeParagraph(heading, 'Heading1'),
      ...readTextBlocks(text).map(writeBlock),
    ]),
    ...(openPoints.length > 0
      ? [writeParagraph('Still open', 'Heading1'), writeBlock({ kind: 'list', items: openPoints })]
      : []),
  ].join('');
  return `${XML_START}<w:document xmlns:w="${WORD_NAMES}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

function writeBlock(block: TextBlock): string {
  switch (block.kind) {
    case 'paragraph':
      return writeParagraph(block.text);
    case 'list':
      return block.items.map((item) => writeParagraph(item, 'ListBullet')).join('');
    case 'table':
      return writeTable(block.header, block.rows);
  }
}

function writeParagraph(text: string, styleId = 'Normal', isBold = false): string {
  const weight = isBold ? '<w:rPr><w:b/><w:bCs/></w:rPr>' : '';
  const lines = text
    .split(/\r?\n/)
    .map((line) => `<w:t xml:space="preserve">${writeXmlText(line)}</w:t>`)
    .join('<w:br/>');
  return `<w:p><w:pPr><w:pStyle w:val="${styleId}"/></w:pPr><w:r>${weight}${lines}</w:r></w:p>`;
}

function writeTable(header: string[], rows: string[][]): string {
  const columnCount = Math.max(header.length, ...rows.map((row) => row.length));
  const width = Math.floor(TEXT_WIDTH_TWIPS / columnCount);
  const writtenRows = [writeRow(header, true), ...rows.map((row) => writeRow(row, false))].join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${width * columnCount}" w:type="dxa"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columnCount)}</w:tblGrid>${writtenRows}</w:tbl><w:p/>`;

  function writeRow(cells: string[], isHeader: boolean): string {
    const written = Array.from({ length: columnCount }, (_, index) => {
      const text = writeParagraph(cells[index] ?? '', 'Normal', isHeader);
      return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${text}</w:tc>`;
    });
    const look = `<w:trPr><w:cantSplit/>${isHeader ? '<w:tblHeader/>' : ''}</w:trPr>`;
    return `<w:tr>${look}${written.join('')}</w:tr>`;
  }
}
