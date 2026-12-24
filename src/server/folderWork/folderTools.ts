import { platform } from 'node:os';
import { fail, shortText, succeed, type Tool } from '../toolParts.ts';
import { createAskingTool } from '../soloWork/askingTool.ts';
import { tellOwner } from '../soloWork/tellOwner.ts';
import { createChangeTools } from './changeTools.ts';
import { createLookTools } from './lookTools.ts';
import { runCommand } from './runCommand.ts';
import { findPlace } from './workFolder.ts';

const COMMAND_LIMIT_MINUTES = 5;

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
