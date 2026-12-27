import type { AskedAction } from '../../shared/events.ts';
import type { ToolDescription } from '../model.ts';
import { redactSecrets } from '../secrets.ts';
import { fail, type Tool, type ToolContext, type ToolOutcome } from '../toolParts.ts';
import { describeUndo } from '../folderWork/undoChange.ts';
import type { Refusal } from '../folderWork/workFolder.ts';

export type PreparedAction =
  | { ok: true; action: AskedAction; isFree?: boolean; carryOut(): Promise<ToolOutcome> }
  | Refusal;

export function createAskingTool(
  description: ToolDescription,
  prepare: (input: unknown, context: ToolContext) => Promise<PreparedAction>,
): Tool {
  return {
    ...description,
    async execute(input, context) {
      const { askedAction, answer, undoNews } = findRequest(context);
      if (answer) {
        const outcome = answer.allowed
          ? await carryOutAskedAction(askedAction, input, context)
          : fail(describeRefusal(answer.comment));
        return addNews(outcome, undoNews);
      }
      const prepared = await prepare(input, context);
      if (!prepared.ok) return fail(prepared.message);
      const { action, isFree, carryOut } = prepared;
      if (isFree) return carryOut();
      context.record({
        type: 'permission.requested',
        data: { callId: context.callId, action },
      });
      return { status: 'waitingForOwner' };
    },
  };

  async function carryOutAskedAction(
    askedAction: AskedAction | null,
    input: unknown,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const prepared = await prepare(input, context);
    if (!prepared.ok) return fail(prepared.message);
    return isSameAction(askedAction, prepared.action)
      ? prepared.carryOut()
      : fail(
          'Not done. Something changed after the owner said yes, so that yes does not count anymore. Look again.',
        );
  }
}

function findRequest({ callId, runEvents }: ToolContext) {
  let askedAction: AskedAction | null = null;
  let answer: { allowed: boolean; comment: string } | null = null;
  const undoNews: string[] = [];
  for (const event of runEvents) {
    if (event.type === 'permission.requested' && event.data.callId === callId) {
      askedAction = event.data.action;
    }
    if (event.type === 'permission.answered' && event.data.callId === callId) answer = event.data;
    if (event.type === 'file.undone' && askedAction) undoNews.push(describeUndo(event.data));
  }
  return { askedAction, answer, undoNews };
}

function addNews(outcome: ToolOutcome, news: string[]): ToolOutcome {
  return outcome.status === 'finished'
    ? { ...outcome, resultText: [outcome.resultText, ...news].join('\n\n') }
    : outcome;
}

function isSameAction(askedAction: AskedAction | null, action: AskedAction): boolean {
  return JSON.stringify(askedAction) === redactSecrets(JSON.stringify(action));
}

function describeRefusal(comment: string): string {
  return comment === ''
    ? 'Not done. The owner said no, without a reason. Find another way, or ask them what they want.'
    : `Not done. The owner said no before it started. This is their reason, in their words: ${comment}`;
}
