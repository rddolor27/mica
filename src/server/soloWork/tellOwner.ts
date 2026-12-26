import { succeed, type Tool } from '../toolParts.ts';

const MAX_MESSAGE_LENGTH = 20_000;

export const tellOwner = createTellOwner(
  'Plain text, the answer first. Start a new line for each paragraph, and start each list item with "- ". Other markup is not shown.',
);

export const tellOwnerInChat = createTellOwner(
  'The answer first, with the markup that your instructions name.',
);

function createTellOwner(howToWrite: string): Tool {
  return {
    name: 'tell_owner',
    description:
      'Write to the owner. Use it to give your answer when the work is done, to ask something that only they know, or to say that you cannot go on. You can also use it in the middle of the work, for something they should know at once.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          minLength: 1,
          maxLength: MAX_MESSAGE_LENGTH,
          description: howToWrite,
        },
        workGoesOn: {
          type: 'boolean',
          description:
            'true when you still have a step to do now. false when everything is done or you need a reply. After false you do nothing until the owner writes back.',
        },
      },
      required: ['text', 'workGoesOn'],
      additionalProperties: false,
    },
    execute(input, { record }) {
      const message = input as { text: string; workGoesOn: boolean };
      record({ type: 'owner.told', data: message });
      return message.workGoesOn
        ? succeed('The owner can read it. Go on with your next step.')
        : succeed('The owner has your answer.', { completesRun: true });
    },
  };
}
