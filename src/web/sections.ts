import { type GoalView, isChat } from '../shared/goalView.ts';
import { findElement } from './dom.ts';

const CHAT_HASH = '#/chat';
const USAGE_HASH = '#/usage';

export type WorkSection = 'harness' | 'chat';

export type OpenPlace = {
  goal: GoalView | undefined;
  workSection: WorkSection;
  isUsageOpen: boolean;
};

const lastHashes: Record<WorkSection, string> = { harness: '#', chat: CHAT_HASH };
let workHash = '';

export function readOpenPlace(goals: ReadonlyMap<string, GoalView>): OpenPlace {
  const isUsageOpen = location.hash === USAGE_HASH;
  if (!isUsageOpen) workHash = location.hash;
  const foundGoal = goals.get(workHash.slice(1));
  const showsChat = foundGoal ? isChat(foundGoal) : workHash === CHAT_HASH;
  return {
    goal: foundGoal?.isDeleted ? undefined : foundGoal,
    workSection: showsChat ? 'chat' : 'harness',
    isUsageOpen,
  };
}

export function showSections({ workSection, isUsageOpen }: OpenPlace): void {
  lastHashes[workSection] = workHash || '#';
  document.body.dataset.section = isUsageOpen ? 'usage' : workSection;
  const links = {
    harness: findElement<HTMLAnchorElement>('open-harness'),
    chat: findElement<HTMLAnchorElement>('open-chat'),
    usage: findElement<HTMLAnchorElement>('open-usage'),
  };
  links.harness.href = lastHashes.harness;
  links.chat.href = lastHashes.chat;
  for (const [section, link] of Object.entries(links)) {
    link.ariaCurrent = section === document.body.dataset.section ? 'page' : null;
  }
  findElement('idea-list-part').hidden = workSection !== 'harness';
  findElement('chat-list-part').hidden = workSection !== 'chat';
  findElement('team-part').hidden = workSection !== 'harness';
}

export function openWork(goalId: string): void {
  location.hash = goalId;
}

export function openNewChat(): void {
  location.hash = CHAT_HASH;
}
