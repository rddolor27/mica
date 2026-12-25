import type { GoalView } from './goalView.ts';

export const FIRST_PROJECT = 'General';
export const WEB_PROJECT = 'Web';
export const PROMPT_PROJECT = 'Prompts';
export const MAX_PROJECT_NAME_LENGTH = 40;

export type Project = { name: string; goalsOldestFirst: GoalView[] };

export function groupByProject(goalsOldestFirst: Iterable<GoalView>): Project[] {
  const goalsByName = Map.groupBy(goalsOldestFirst, ({ project }) => project);
  return [...goalsByName].map(([name, goals]) => ({ name, goalsOldestFirst: goals }));
}
