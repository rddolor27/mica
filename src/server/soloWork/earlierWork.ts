import type { FolderLook } from '../../shared/events.ts';
import { describeAction } from '../../shared/askedActions.ts';
import type { ConversationItem } from '../../shared/goalView.ts';
import { describeUndo } from '../folderWork/undoChange.ts';

const MAX_EARLIER_CHARACTERS = 40_000;
const MAX_OUTPUT_CHARACTERS = 1500;
const MAX_APP_OUTPUT_CHARACTERS = 4000;

export function describeEarlierWork(
  conversation: ConversationItem[],
  unansweredCount: number,
): string {
  const ownerTexts = conversation.filter(({ kind }) => kind === 'ownerText');
  const unansweredTexts = ownerTexts.slice(ownerTexts.length - unansweredCount);
  const steps = conversation
    .filter((item) => !unansweredTexts.includes(item))
    .flatMap((item) => describeStep(item) ?? []);
  return keepNewest(steps).join('\n');
}

function describeStep(item: ConversationItem): string | null {
  switch (item.kind) {
    case 'ownerText': {
      const names = item.files.map(({ name }) => name).join(', ');
      return `The owner: ${item.text}${names === '' ? '' : `\n(The owner attached: ${names})`}`;
    }
    case 'ownerTold':
      return `You said: ${item.text}`;
    case 'answerCutOff':
      return `You started to say this, but it was cut off: ${item.text}`;
    case 'skillOpened':
      return item.openedBy === 'agent' && item.fileName === null
        ? `You worked with the skill ${item.name}. Open it again when you go on with that work.`
        : null;
    case 'folderLooked':
      return describeLook(item);
    case 'fileChanged':
      return `You ${item.isNew ? 'made' : 'changed'} ${item.path}.`;
    case 'changeUndone':
      return describeUndo(item);
    case 'commandAllowed':
      return `The owner allowed this command: ${item.command}`;
    case 'commandFinished': {
      const end = item.problem ?? `It ended with exit code ${item.exitCode}.`;
      const output = item.output.slice(-MAX_OUTPUT_CHARACTERS);
      return output === '' ? end : `${end} The end of its output:\n${output}`;
    }
    case 'appUsed': {
      const { appName, title, input, output, problem } = item;
      const shownInput = input.slice(0, MAX_OUTPUT_CHARACTERS);
      const use = `You used "${title}" of ${appName} with ${shownInput}. ${problem ?? ''}`.trimEnd();
      return output === ''
        ? use
        : `${use} The start of what the app answered:\n${output.slice(0, MAX_APP_OUTPUT_CHARACTERS)}`;
    }
    case 'webPageRead':
      return `You read the page "${item.title}" at ${item.address}.`;
    case 'webActionAllowed':
      return `The owner allowed this: ${describeAction(item.action)}.`;
    case 'actionRefused':
      return `The owner said no to this: ${describeAction(item.action)}. ${item.comment}`.trim();
    case 'paused':
      return `The work stopped: ${item.message}`;
    default:
      return null;
  }
}

function describeLook({ did, target }: FolderLook): string {
  switch (did) {
    case 'listed':
      return target === '.' ? 'You listed the files.' : `You listed the files in ${target}.`;
    case 'read':
      return `You read ${target}.`;
    case 'searched':
      return `You searched for "${target}".`;
  }
}

function keepNewest(steps: string[]): string[] {
  let characterCount = 0;
  const firstKept = steps.findLastIndex((step) => {
    characterCount += step.length;
    return characterCount > MAX_EARLIER_CHARACTERS;
  });
  return firstKept === -1
    ? steps
    : ['(Older work is left out here.)', ...steps.slice(firstKept + 1)];
}
