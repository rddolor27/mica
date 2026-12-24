import type { TaskDocument } from '../shared/events.ts';
import { findWorkTask } from '../shared/work.ts';
import { fail, shortText, succeed, type Tool } from './toolParts.ts';

export const MAX_DOCUMENT_CHARACTERS = 12_000;

export const saveDocument: Tool = {
  name: 'save_document',
  description: `Save the complete document. This ends your task, and QA checks it after you. All sections together can have at most ${MAX_DOCUMENT_CHARACTERS} characters.`,
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 120, description: 'The name of the document.' },
      summary: shortText('What the document says, in two or three plain sentences.'),
      sections: {
        type: 'array',
        minItems: 1,
        maxItems: 20,
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string', minLength: 1, maxLength: 120, description: 'A short heading.' },
            text: {
              type: 'string',
              minLength: 1,
              maxLength: MAX_DOCUMENT_CHARACTERS,
              description:
                'Plain text. Start a new line for each paragraph, and start each list item with "- ". For a table, write one line for each row, such as "| Room | Price |", with "| --- | --- |" as the second line. Other markup is not shown.',
            },
          },
          required: ['heading', 'text'],
          additionalProperties: false,
        },
      },
      openPoints: {
        type: 'array',
        maxItems: 20,
        description: 'What you could not know or finish, so that the owner can fill it in.',
        items: shortText('One open point.'),
      },
    },
    required: ['title', 'summary', 'sections', 'openPoints'],
    additionalProperties: false,
  },
  execute(input, { goal, planTaskId, record }) {
    if (!goal.work || !planTaskId) return fail('There is no task to write a document for.');
    const document = input as TaskDocument;
    const characterCount = document.sections.reduce((total, { text }) => total + text.length, 0);
    if (characterCount > MAX_DOCUMENT_CHARACTERS) {
      return fail(
        `Not saved. The sections have ${characterCount} characters, and ${MAX_DOCUMENT_CHARACTERS} is the most. Keep what the task asks for and shorten the rest.`,
      );
    }
    const { version } = findWorkTask(goal.work, planTaskId);
    record({ type: 'document.saved', data: { planTaskId, version: version + 1, document } });
    return succeed('Saved.', { completesRun: true });
  },
};
