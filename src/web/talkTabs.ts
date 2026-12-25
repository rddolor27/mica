import { type GoalView, isChat } from '../shared/goalView.ts';
import { findElement } from './dom.ts';
import type { WorkSection } from './sections.ts';

type TalkPart = 'conversation' | 'documents';

let shownGoalId: string | undefined;

export function prepareTalkTabs(): void {
  findElement('show-conversation').addEventListener('click', () => {
    showPart('conversation');
    findElement('action-area').scrollIntoView({ block: 'end' });
  });
  findElement('show-documents').addEventListener('click', openDocuments);
  showPart('conversation');
}

const START_NAMES: Record<WorkSection, string> = { harness: 'New idea', chat: 'New chat' };

export function showTalkHeader(goal: GoalView | undefined, workSection: WorkSection): void {
  findElement('show-conversation').textContent = goal ? 'Conversation' : START_NAMES[workSection];
  findElement('show-documents').hidden = !goal?.page;
  findElement('talk-path').hidden = !goal;
  findElement('open-project').textContent = goal?.soloWork?.folder ?? goal?.project ?? '';
  findElement('open-title').textContent = goal?.title ?? '';
  const makeIdea = findElement<HTMLButtonElement>('make-idea');
  makeIdea.hidden = !goal || !isChat(goal) || !hasAnswer(goal);
  makeIdea.disabled = goal?.stage === 'working';
  if (goal?.id === shownGoalId) return;
  shownGoalId = goal?.id;
  showPart('conversation');
}

function hasAnswer({ conversation }: GoalView): boolean {
  return conversation.some(({ kind }) => kind === 'ownerTold');
}

export function openDocuments(): void {
  showPart('documents');
  findElement('talk-scroll').scrollTop = 0;
  findElement('page-panel').focus({ preventScroll: true });
}

function showPart(part: TalkPart): void {
  findElement('talk-scroll').dataset.shows = part;
  findElement('show-conversation').ariaPressed = String(part === 'conversation');
  findElement('show-documents').ariaPressed = String(part === 'documents');
}
