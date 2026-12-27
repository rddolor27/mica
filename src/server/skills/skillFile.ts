import type { SkillContent } from '../../shared/skills.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';

const HEADER = /^---[ \t]*\n([\s\S]*?\n)??---[ \t]*(?:\n|$)/;
const FIELD_NAME = /^([a-z][\w-]*)[ \t]*:/i;
const BLOCK_START = /^([|>])[-+\d]*(?:\s+#.*)?$/;

type HeaderField = { name: string; lines: string[] };

export type SkillFile = SkillContent & { startsOnlyByOwner: boolean; header: HeaderField[] };

export function parseSkillFile(text: string): { ok: true; file: SkillFile } | Refusal {
  const [headerPart, headerText = ''] = HEADER.exec(text) ?? [];
  if (headerPart === undefined) {
    return refuse('SKILL.md must start with a name and a description between two lines of ---.');
  }
  const header = splitHeader(headerText);
  const description = readField(header, 'description');
  if (description === '') return refuse('SKILL.md has no description.');
  return {
    ok: true,
    file: {
      name: readField(header, 'name'),
      description,
      instructions: text.slice(headerPart.length).trim(),
      startsOnlyByOwner: readField(header, 'disable-model-invocation') === 'true',
      header,
    },
  };
}

export function writeSkillFile(
  { name, description, instructions }: SkillContent,
  header: HeaderField[],
): string {
  const otherLines = header
    .filter((field) => field.name !== 'name' && field.name !== 'description')
    .flatMap(({ lines }) => lines);
  return [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    ...otherLines,
    '---',
    '',
    instructions,
    '',
  ].join('\n');
}

function splitHeader(headerText: string): HeaderField[] {
  const fields: HeaderField[] = [];
  for (const line of headerText.trimEnd().split('\n')) {
    const name = FIELD_NAME.exec(line)?.[1]?.toLowerCase();
    if (name) fields.push({ name, lines: [line] });
    else fields.at(-1)?.lines.push(line);
  }
  return fields;
}

function readField(header: HeaderField[], wantedName: string): string {
  const field = header.find(({ name }) => name === wantedName);
  if (!field) return '';
  const [firstLine = '', ...moreLines] = field.lines;
  const start = firstLine.slice(firstLine.indexOf(':') + 1).trim();
  const blockKind = BLOCK_START.exec(start)?.[1];
  if (blockKind) {
    return moreLines
      .map((line) => line.trim())
      .join(blockKind === '|' ? '\n' : ' ')
      .trim();
  }
  const isComment = (line: string) => line.startsWith('#');
  return unquote([start, ...moreLines.map((line) => line.trim())].filter((line) => !isComment(line)).join(' '));
}

function unquote(value: string): string {
  const inDoubleQuotes = /^"((?:[^"\\]|\\.)*)"/.exec(value)?.[1];
  if (inDoubleQuotes !== undefined) {
    return inDoubleQuotes.replace(/\\(.)/g, (_, escaped: string) => (escaped === 'n' ? '\n' : escaped));
  }
  const inSingleQuotes = /^'((?:[^']|'')*)'/.exec(value)?.[1];
  if (inSingleQuotes !== undefined) return inSingleQuotes.replaceAll("''", "'");
  return value.replace(/\s#.*$/, '').trim();
}
