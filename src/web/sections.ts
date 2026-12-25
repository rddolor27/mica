import { findWorkSection, type GoalView, type WorkSection } from '../shared/goalView.ts';
import { findElement } from './dom.ts';

const USAGE_HASH = '#/usage';

export const START_HASHES: Record<WorkSection, string> = {
  chat: '#/chat',
  session: '#/session',
  team: '#/team',
};

export type OpenPlace = {
  goal: GoalView | undefined;
  workSection: WorkSection;
  isUsageOpen: boolean;
};

const lastHashes = { ...START_HASHES };
let workHash = '';

export function readOpenPlace(goals: ReadonlyMap<string, GoalView>): OpenPlace {
  const isUsageOpen = location.hash === USAGE_HASH;
  if (!isUsageOpen) workHash = location.hash;
  const foundGoal = goals.get(workHash.slice(1));
  return {
    goal: foundGoal?.isDeleted ? undefined : foundGoal,
    workSection: foundGoal ? findWorkSection(foundGoal) : findStartSection(workHash),
    isUsageOpen,
  };
}

export function showSections({ workSection, isUsageOpen }: OpenPlace): void {
  lastHashes[workSection] = workHash || START_HASHES[workSection];
  document.body.dataset.section = isUsageOpen ? 'usage' : workSection;
  const links = {
    chat: findElement<HTMLAnchorElement>('open-chat'),
    session: findElement<HTMLAnchorElement>('open-session'),
    team: findElement<HTMLAnchorElement>('open-team'),
    usage: findElement<HTMLAnchorElement>('open-usage'),
  };
  links.chat.href = lastHashes.chat;
  links.session.href = lastHashes.session;
  links.team.href = lastHashes.team;
  for (const [section, link] of Object.entries(links)) {
    link.ariaCurrent = section === document.body.dataset.section ? 'page' : null;
  }
  findElement('chat-list-part').hidden = workSection !== 'chat';
  findElement('session-list-part').hidden = workSection !== 'session';
  findElement('idea-list-part').hidden = workSection !== 'team';
  findElement('team-part').hidden = workSection !== 'team';
}

export function openWork(goalId: string): void {
  location.hash = goalId;
}

export function openStartPage(section: WorkSection): void {
  location.hash = START_HASHES[section];
}

function findStartSection(hash: string): WorkSection {
  if (hash === START_HASHES.session) return 'session';
  return hash === START_HASHES.team ? 'team' : 'chat';
}
