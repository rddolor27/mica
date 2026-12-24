import { succeed, fail, type Tool, type ToolContext } from '../toolParts.ts';
import { createAskingTool, type PreparedAction } from '../soloWork/askingTool.ts';
import { compareTexts, showNewText } from './fileDiff.ts';
import { pathDescription } from './lookTools.ts';
import { canHoldPlainText } from './readableFile.ts';
import {
  encodeText,
  findFingerprint,
  readTextFile,
  type TextFile,
  writeTextFile,
} from './textFile.ts';
import { findPlace, type Place, refuse } from './workFolder.ts';

const MAX_TEXT_LENGTH = 200_000;

export function createChangeTools(folder: string): Tool[] {
  return [createChangeFile(folder), createWriteFile(folder)];
}

function createChangeFile(folder: string): Tool {
  return createAskingTool(
    {
      name: 'change_file',
      description:
        'Replace one part of a file and leave the rest as it is. The owner sees the change first and can say no. Read the file before you change it.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', minLength: 1, description: pathDescription },
          oldText: {
            type: 'string',
            minLength: 1,
            maxLength: MAX_TEXT_LENGTH,
            description:
              'The part to replace, copied exactly from the file, with the same spaces and line breaks. It must be in the file only once, so take enough lines around it.',
          },
          newText: {
            type: 'string',
            maxLength: MAX_TEXT_LENGTH,
            description: 'What comes in its place. Empty to remove the part.',
          },
        },
        required: ['path', 'oldText', 'newText'],
        additionalProperties: false,
      },
    },
    async (input, context) => {
      const { path, oldText, newText } = input as {
        path: string;
        oldText: string;
        newText: string;
      };
      const place = findPlace(folder, path);
      if (!place.ok) return place;
      const file = await readTextFile(place);
      if (!file.ok) return file;
      const pieces = file.text.split(useOneLineBreak(oldText));
      const [before = '', after = ''] = pieces;
      if (pieces.length === 1) {
        return refuse(
          `Nothing changed. oldText is not in ${place.path}. Read the file again and copy the part exactly.`,
        );
      }
      if (pieces.length > 2) {
        return refuse(
          `Nothing changed. oldText is ${pieces.length - 1} times in ${place.path}. Take more lines around it, so that it fits only one place.`,
        );
      }
      const text = before + useOneLineBreak(newText) + after;
      return prepareChange(context, place, { ...file, text }, file.text);
    },
  );
}

function createWriteFile(folder: string): Tool {
  return createAskingTool(
    {
      name: 'write_file',
      description:
        'Make a new text file, or replace everything in a text file that you have read. It can\'t make Word, Excel or PDF files. The owner sees the text first and can say no. To change a part of a file, use change_file. Missing folders are made too.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', minLength: 1, description: pathDescription },
          text: {
            type: 'string',
            maxLength: MAX_TEXT_LENGTH,
            description: 'The complete text of the file.',
          },
        },
        required: ['path', 'text'],
        additionalProperties: false,
      },
    },
    async (input, context) => {
      const { path, text: givenText } = input as { path: string; text: string };
      const place = findPlace(folder, path);
      if (!place.ok) return place;
      if (!canHoldPlainText(place.path)) {
        return refuse(
          `${place.path} was not made. This tool writes plain text, and a program would not open that under this name. Use .txt, .md or .csv.`,
        );
      }
      const text = useOneLineBreak(givenText);
      if (!place.exists) {
        return prepareChange(context, place, { text, lineBreak: '\n', startsWithMark: false }, null);
      }
      const file = await readTextFile(place);
      if (!file.ok) return file;
      if (!hasRead(context, place.path)) {
        return refuse(`${place.path} already exists. Read it first, then replace or change it.`);
      }
      return prepareChange(context, place, { ...file, text }, file.text);
    },
  );
}

function prepareChange(
  { goal, record }: ToolContext,
  place: Place,
  file: TextFile,
  textBefore: string | null,
): PreparedAction {
  if (file.text === textBefore) return refuse(`${place.path} already has this text.`);
  const change = {
    path: place.path,
    isNew: textBefore === null,
    lines: textBefore === null ? showNewText(file.text) : compareTexts(textBefore, file.text),
  };
  return {
    ok: true,
    isFree: goal.soloWork?.mayChangeFiles,
    action: { kind: 'changeFile', ...change },
    async carryOut() {
      const written = await writeTextFile(place, file);
      if (!written.ok) return fail(`Nothing changed. ${written.message}`);
      const fingerprints = {
        before:
          textBefore === null ? null : findFingerprint(encodeText({ ...file, text: textBefore })),
        after: findFingerprint(encodeText(file)),
      };
      record({ type: 'file.changed', data: { ...change, fingerprints } });
      return succeed(change.isNew ? `Made ${place.path}.` : `Changed ${place.path}.`);
    },
  };
}

function hasRead({ runEvents }: ToolContext, path: string): boolean {
  return runEvents.some(
    ({ type, data }) => type === 'folder.looked' && data.did === 'read' && data.target === path,
  );
}

function useOneLineBreak(text: string): string {
  return text.replaceAll('\r\n', '\n');
}
