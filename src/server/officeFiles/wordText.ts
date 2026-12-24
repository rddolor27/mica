import { type Archive, findMainPart, findPartOfType } from './archive.ts';
import { writeTextTable } from './textTable.ts';
import { failAsDamaged } from './unreadableFile.ts';
import { createLabeller, type ParagraphLook, readParagraphLook } from './wordLabels.ts';
import { createLengthLimit } from './writtenLength.ts';
import { type OpenTag, readAttribute, type XmlPiece } from './xml.ts';

const LEFT_OUT_TAGS = ['Fallback', 'del', 'moveFrom', 'pPrChange', 'rPrChange', 'sectPrChange'];
const MOST_COLUMNS_OF_A_CELL = 20;

type Paragraph = { text: string; look: ParagraphLook };

type Cell = { lines: string[]; columnCount: number };

type Table = { rows: string[][] };

type NotShown = 'footnotes' | 'comments' | 'the header and footer' | 'text that a tracked change removed';

export function readWordText(archive: Archive): string {
  const mainPart = findMainPart(archive);
  const relations = archive.readRelations(mainPart);
  const readRelated = (type: string) => {
    const name = findPartOfType(relations, type);
    return (name && archive.readPart(name)) || [];
  };
  const label = createLabeller(readRelated('styles'), readRelated('numbering'));
  const { lines, notShown } = readBody(archive.readPart(mainPart) ?? failAsDamaged(), label);
  const note = notShown.length > 0 ? [`(Not shown here: ${notShown.join(', ')}.)`, ''] : [];
  return leaveOutRepeatedGaps([...note, ...lines]).join('\n').trim();
}

function readBody(
  pieces: Iterable<XmlPiece>,
  label: (look: ParagraphLook) => string,
): { lines: string[]; notShown: NotShown[] } {
  const lines: string[] = [];
  const cells: Cell[] = [];
  const tables: Table[] = [];
  const paragraphs: Paragraph[] = [];
  const notShown = new Set<NotShown>();
  const checkLength = createLengthLimit();
  let leftOutDepth = 0;
  let isText = false;
  let isLook = false;
  let pictureName = '';

  for (const piece of pieces) {
    if (leftOutDepth > 0) {
      if (piece.kind === 'open') leftOutDepth += 1;
      if (piece.kind === 'close') leftOutDepth -= 1;
    } else if (piece.kind === 'open') openTag(piece);
    else if (piece.kind === 'close') closeTag(piece.name);
    else if (isText) addText(piece.text);
  }
  return { lines, notShown: [...notShown] };

  function openTag(tag: OpenTag): void {
    if (LEFT_OUT_TAGS.includes(tag.name)) {
      leftOutDepth = 1;
      if (tag.name === 'del' && !isLook) notShown.add('text that a tracked change removed');
      return;
    }
    const paragraph = paragraphs.at(-1);
    if (isLook && paragraph) readParagraphLook(tag, paragraph.look);
    switch (tag.name) {
      case 'p':
        paragraphs.push({ text: '', look: {} });
        break;
      case 'pPr':
        isLook = true;
        break;
      case 't':
        isText = true;
        break;
      case 'tab':
        if (!isLook) addText('\t');
        break;
      case 'br':
      case 'cr':
        addText('\n');
        break;
      case 'noBreakHyphen':
        addText('-');
        break;
      case 'docPr':
        pictureName = readAttribute(tag, 'descr') ?? '';
        break;
      case 'blip':
      case 'imagedata':
        addText(pictureName === '' ? '[picture]' : `[picture: ${pictureName}]`);
        break;
      case 'chart':
        addText('[chart]');
        break;
      case 'tbl':
        tables.push({ rows: [] });
        break;
      case 'tr':
        tables.at(-1)?.rows.push([]);
        break;
      case 'tc':
        cells.push({ lines: [], columnCount: 1 });
        break;
      case 'gridSpan':
        setColumnCount(Number(readAttribute(tag, 'val')) || 1);
        break;
      case 'footnoteReference':
      case 'endnoteReference':
        notShown.add('footnotes');
        break;
      case 'commentReference':
        notShown.add('comments');
        break;
      case 'headerReference':
      case 'footerReference':
        notShown.add('the header and footer');
        break;
    }
  }

  function closeTag(name: string): void {
    if (name === 't') isText = false;
    if (name === 'pPr') isLook = false;
    if (name === 'p') addParagraph(paragraphs.pop());
    if (name === 'tc') addCell(cells.pop());
    if (name === 'tbl') addTable(tables.pop());
  }

  function addText(text: string): void {
    const paragraph = paragraphs.at(-1);
    if (paragraph) paragraph.text += text;
  }

  function addParagraph(paragraph: Paragraph | undefined): void {
    const text = paragraph?.text.trimEnd() ?? '';
    if (!paragraph || text === '') return addLines(['']);
    const start = label(paragraph.look);
    if (start.startsWith('#')) addLines(['']);
    addLines(`${start}${text}`.split('\n'));
  }

  function addCell(cell: Cell | undefined): void {
    if (!cell) return;
    const text = cell.lines.join('\n').trim();
    const emptyCells = Array<string>(cell.columnCount - 1).fill('');
    tables.at(-1)?.rows.at(-1)?.push(text, ...emptyCells);
  }

  function addTable(table: Table | undefined): void {
    const rows = table?.rows.filter((row) => row.length > 0) ?? [];
    addLines(['']);
    addLines(writeTextTable(rows));
    addLines(['']);
  }

  function addLines(added: string[]): void {
    const target = cells.at(-1)?.lines ?? lines;
    for (const line of added) {
      checkLength(line);
      target.push(line);
    }
  }

  function setColumnCount(columnCount: number): void {
    const cell = cells.at(-1);
    if (cell) cell.columnCount = Math.min(Math.max(1, columnCount), MOST_COLUMNS_OF_A_CELL);
  }
}

function leaveOutRepeatedGaps(lines: string[]): string[] {
  return lines.filter((line, index) => line !== '' || lines[index - 1] !== '');
}
