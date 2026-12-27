import { join } from 'node:path';
import { fail, succeed, type Tool, type ToolContext, type ToolOutcome } from '../toolParts.ts';
import { readAsText } from './readableFile.ts';
import { type FoundEntry, walkFolder } from './walkFolder.ts';
import { findPlace } from './workFolder.ts';

const MAX_LISTED = 300;
const MAX_WALKED = 20_000;
const MAX_READ_LINES = 500;
const MAX_READ_CHARACTERS = 30_000;
const MAX_MATCHES = 80;
const MAX_MATCH_LENGTH = 200;
const SEARCH_LIMIT_MS = 20_000;

const ENTRY_NOTES: Record<FoundEntry['kind'], string> = {
  file: '',
  folder: '/',
  closed: ' (closed, it may hold keys)',
  notOpened: ' (not opened)',
};

export const pathDescription = 'A path inside the folder, such as notes/plan.txt.';

export function createLookTools(folder: string): Tool[] {
  return [createListFiles(folder), createReadFile(folder), createSearchFiles(folder)];
}

function createListFiles(folder: string): Tool {
  return {
    name: 'list_files',
    description: `See which files and folders there are, also in the folders below. Returns at most ${MAX_LISTED} names. Folders with installed packages or build results are named but not opened. To see inside one, give its path.`,
    inputSchema: {
      type: 'object',
      properties: {
        folder: { type: 'string', minLength: 1, description: 'The folder to list. Use "." for all.' },
        namePart: {
          type: 'string',
          description: 'Show only names that contain this text, such as ".md" or "invoice".',
        },
      },
      required: ['folder'],
      additionalProperties: false,
    },
    async execute(input, context) {
      const { folder: givenPath, namePart = '' } = input as { folder: string; namePart?: string };
      const place = findPlace(folder, givenPath);
      if (!place.ok) return fail(place.message);
      if (!place.exists) return fail(`There is no ${place.path}.`);
      const wantedPart = namePart.toLowerCase();
      const names: string[] = [];
      let walkedCount = 0;
      let foundCount = 0;
      for await (const { path, kind } of walkFolder(folder, place.path, context.signal)) {
        walkedCount += 1;
        if (walkedCount > MAX_WALKED) break;
        if (!path.toLowerCase().includes(wantedPart)) continue;
        foundCount += 1;
        if (names.length < MAX_LISTED) names.push(path + ENTRY_NOTES[kind]);
      }
      recordLook(context, 'listed', place.path);
      if (names.length === 0) {
        return succeed(namePart ? `No name contains "${namePart}".` : `${place.path} is empty.`);
      }
      const isCut = foundCount > names.length || walkedCount > MAX_WALKED;
      const note = isCut
        ? `\n\nThese are the first ${names.length} names, and there are more. Give a folder or a namePart to see others.`
        : '';
      return succeed(names.join('\n') + note);
    },
  };
}

function createReadFile(folder: string): Tool {
  return {
    name: 'read_file',
    description: `Read a text, Word (.docx), Excel (.xlsx) or PDF file. Returns at most ${MAX_READ_LINES} lines at once. Word, Excel and PDF files come as plain text, and you can't change them. It can't read pictures.`,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', minLength: 1, description: pathDescription },
        firstLine: {
          type: 'integer',
          minimum: 1,
          description: 'The line to start at, to read the next part of a long file.',
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
    async execute(input, context) {
      const { path: givenPath, firstLine = 1 } = input as { path: string; firstLine?: number };
      const place = findPlace(folder, givenPath);
      if (!place.ok) return fail(place.message);
      const file = await readAsText(place);
      if (!file.ok) return fail(file.message);
      recordLook(context, 'read', place.path);
      return showLines(place.path, file.text, firstLine);
    },
  };
}

export function showLines(path: string, text: string, firstLine: number): ToolOutcome {
  if (text === '') return succeed(`${path} is empty.`);
  const allLines = text.split('\n');
  if (firstLine > allLines.length) return fail(`${path} has only ${allLines.length} lines.`);
  const lines = takeLines(allLines.slice(firstLine - 1));
  const lastLine = firstLine + lines.length - 1;
  const next = lastLine < allLines.length ? ` Use firstLine ${lastLine + 1} to read on.` : '';
  return succeed(
    `${path}, lines ${firstLine} to ${lastLine} of ${allLines.length}.${next}\n\n${lines.join('\n')}`,
  );
}

function createSearchFiles(folder: string): Tool {
  return {
    name: 'search_files',
    description: `Find a text in all text, Word, Excel and PDF files. Returns the path, the line number and the line, at most ${MAX_MATCHES} lines. Capital and small letters are the same.`,
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          minLength: 1,
          maxLength: 200,
          description: 'The exact text to look for. It is not a pattern.',
        },
        folder: { type: 'string', minLength: 1, description: 'Where to look. Use "." for all.' },
      },
      required: ['text', 'folder'],
      additionalProperties: false,
    },
    async execute(input, context) {
      const { text, folder: givenPath } = input as { text: string; folder: string };
      const place = findPlace(folder, givenPath);
      if (!place.ok) return fail(place.message);
      if (!place.exists) return fail(`There is no ${place.path}.`);
      const wantedText = text.toLowerCase();
      const latestEndMs = performance.now() + SEARCH_LIMIT_MS;
      const matches: string[] = [];
      let unreadCount = 0;
      let isCut = false;
      for await (const { path, kind } of walkFolder(folder, place.path, context.signal)) {
        isCut = matches.length >= MAX_MATCHES || performance.now() > latestEndMs;
        if (isCut) break;
        if (kind !== 'file') continue;
        const file = await readAsText({ fullPath: join(folder, path), path, exists: true });
        if (file.ok) matches.push(...findLines(path, file.text, wantedText));
        else unreadCount += 1;
      }
      recordLook(context, 'searched', text);
      const notes = [
        isCut && 'The search stopped early, so there may be more. Look in a smaller folder.',
        unreadCount > 0 && `${unreadCount} files were not searched, because Mica cannot read them.`,
      ].filter(Boolean);
      const found =
        matches.length > 0 ? matches.slice(0, MAX_MATCHES).join('\n') : `Nothing contains "${text}".`;
      return succeed([found, ...notes].join('\n\n'));
    },
  };
}

function recordLook(
  { record }: ToolContext,
  did: 'listed' | 'read' | 'searched',
  target: string,
): void {
  record({ type: 'folder.looked', data: { did, target } });
}

function takeLines(lines: string[]): string[] {
  const taken: string[] = [];
  let characterCount = 0;
  for (const line of lines.slice(0, MAX_READ_LINES)) {
    characterCount += line.length;
    if (characterCount > MAX_READ_CHARACTERS && taken.length > 0) break;
    taken.push(
      line.length > MAX_READ_CHARACTERS
        ? `${line.slice(0, MAX_READ_CHARACTERS)} (the rest of this long line is left out)`
        : line,
    );
  }
  return taken;
}

function findLines(path: string, text: string, wantedText: string): string[] {
  if (!text.toLowerCase().includes(wantedText)) return [];
  return text.split('\n').flatMap((line, index) => {
    const start = line.toLowerCase().indexOf(wantedText);
    if (start === -1) return [];
    const shownStart = Math.max(0, start - MAX_MATCH_LENGTH / 2);
    return `${path}:${index + 1}: ${line.slice(shownStart, shownStart + MAX_MATCH_LENGTH).trim()}`;
  });
}
