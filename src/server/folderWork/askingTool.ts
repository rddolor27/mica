import type { FolderAction } from '../../shared/events.ts';
import type { ToolDescription } from '../model.ts';
import { redactSecrets } from '../secrets.ts';
import { fail, type Tool, type ToolContext, type ToolOutcome } from '../toolParts.ts';
import type { Refusal } from './workFolder.ts';

export type PreparedAction =
  | { ok: true; action: FolderAction; carryOut(): Promise<ToolOutcome> }
  | Refusal;

export function createAskingTool(
  description: ToolDescription,
  prepare: (input: unknown, context: ToolContext) => Promise<PreparedAction>,
): Tool {
  return {
    ...description,
    async execute(input, context) {
      const { askedAction, answer } = findRequest(context);
      if (answer && !answer.allowed) return fail(describeRefusal(answer.comment));
      const prepared = await prepare(input, context);
      if (!prepared.ok) return fail(prepared.message);
      const { action, carryOut } = prepared;
      if (answer) {
        return isSameAction(askedAction, action)
          ? carryOut()
          : fail(
              'Not done. The file changed after the owner said yes, so that yes does not count anymore. Read the file again.',
            );
      }
      if (action.kind === 'changeFile' && context.goal.folderWork?.mayChangeFiles) {
        return carryOut();
      }
      context.record({
        type: 'permission.requested',
        data: { callId: context.callId, action },
      });
      return { status: 'waitingForOwner' };
    },
  };
}

function findRequest({ callId, runEvents }: ToolContext) {
  let askedAction: FolderAction | null = null;
  let answer: { allowed: boolean; comment: string } | null = null;
  for (const event of runEvents) {
    if (event.type === 'permission.requested' && event.data.callId === callId) {
      askedAction = event.data.action;
    }
    if (event.type === 'permission.answered' && event.data.callId === callId) answer = event.data;
  }
  return { askedAction, answer };
}

function isSameAction(askedAction: FolderAction | null, action: FolderAction): boolean {
  return JSON.stringify(askedAction) === redactSecrets(JSON.stringify(action));
}

function describeRefusal(comment: string): string {
  return comment === ''
    ? 'Not done. The owner said no, without a reason. Find another way, or ask them what they want.'
    : `Not done. The owner said no: ${comment}`;
}
