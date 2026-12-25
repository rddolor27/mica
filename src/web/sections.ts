import { type GoalView, isPrompt } from '../shared/goalView.ts';
import { findElement } from './dom.ts';

const PROMPT_HASH = '#/prompt';
const USAGE_HASH = '#/usage';

export type WorkSection = 'harness' | 'prompt';

export type OpenPlace = {
  goal: GoalView | undefined;
  workSection: WorkSection;
  isUsageOpen: boolean;
};

const lastHashes: Record<WorkSection, string> = { harness: '#', prompt: PROMPT_HASH };
let workHash = '';

export function readOpenPlace(goals: ReadonlyMap<string, GoalView>): OpenPlace {
  const isUsageOpen = location.hash === USAGE_HASH;
  if (!isUsageOpen) workHash = location.hash;
  const goal = goals.get(workHash.slice(1));
  const showsPrompt = goal ? isPrompt(goal) : workHash === PROMPT_HASH;
  return { goal, workSection: showsPrompt ? 'prompt' : 'harness', isUsageOpen };
}

export function showSections({ workSection, isUsageOpen }: OpenPlace): void {
  lastHashes[workSection] = workHash || '#';
  document.body.dataset.section = isUsageOpen ? 'usage' : workSection;
  const links = {
    harness: findElement<HTMLAnchorElement>('open-harness'),
    prompt: findElement<HTMLAnchorElement>('open-prompt'),
    usage: findElement<HTMLAnchorElement>('open-usage'),
  };
  links.harness.href = lastHashes.harness;
  links.prompt.href = lastHashes.prompt;
  for (const [section, link] of Object.entries(links)) {
    link.ariaCurrent = section === document.body.dataset.section ? 'page' : null;
  }
  findElement('idea-list-part').hidden = workSection !== 'harness';
  findElement('prompt-list-part').hidden = workSection !== 'prompt';
  findElement('team-part').hidden = workSection !== 'harness';
}

export function openWork(goalId: string): void {
  location.hash = goalId;
}

export function openNewPrompt(): void {
  location.hash = PROMPT_HASH;
}
