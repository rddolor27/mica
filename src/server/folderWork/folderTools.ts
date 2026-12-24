import { platform } from 'node:os';
import { fail, shortText, succeed, type Tool } from '../toolParts.ts';
import { createAskingTool } from './askingTool.ts';
import { createChangeTools } from './changeTools.ts';
import { createLookTools } from './lookTools.ts';
import { runCommand } from './runCommand.ts';
import { findPlace } from './workFolder.ts';

const COMMAND_LIMIT_MINUTES = 5;
const MAX_MESSAGE_LENGTH = 20_000;

export function createFolderTools(folder: string): Tool[] {
  return [
    ...createLookTools(folder),
    ...createChangeTools(folder),
    createRunCommand(folder),
    tellOwner,
  ];
}

function createRunCommand(folder: string): Tool {
  const shell = platform() === 'win32' ? 'the Windows Command Prompt (cmd.exe)' : 'sh';
  return createAskingTool(
    {
      name: 'run_command',
      description: `Run one command in the folder with ${shell}, such as a test, a build or a git command. The owner sees the exact command first and can say no. Returns the exit code and the output. The command can't ask questions, and it is stopped after ${COMMAND_LIMIT_MINUTES} minutes. To see, read or change files, use the other tools.`,
      inputSchema: {
        type: 'object',
        properties: {
          command: { type: 'string', minLength: 1, maxLength: 4000, description: 'The command.' },
          reason: shortText('Why it is needed and what it changes, in one plain sentence.'),
        },
        required: ['command', 'reason'],
        additionalProperties: false,
      },
    },
    async (input, { record, signal }) => {
      const { command, reason } = input as { command: string; reason: string };
      const place = findPlace(folder, '.');
      if (!place.ok) return place;
      return {
        ok: true,
        action: { kind: 'runCommand', command, reason },
        async carryOut() {
          const limitMs = COMMAND_LIMIT_MINUTES * 60_000;
          const { exitCode, output, problem } = await runCommand(command, folder, limitMs, signal);
          record({ type: 'command.finished', data: { command, exitCode, output, problem } });
          const shownOutput = output || '(no output)';
          return problem
            ? fail(`${problem}\n\n${shownOutput}`)
            : succeed(`Exit code ${exitCode}.\n\n${shownOutput}`);
        },
      };
    },
  );
}

const tellOwner: Tool = {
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
        description:
          'Plain text, the answer first. Start a new line for each paragraph, and start each list item with "- ". Other markup is not shown.',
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
