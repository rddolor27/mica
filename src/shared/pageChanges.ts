import type { RequirementsPage } from './events.ts';

export type PageChanges = { added: string[]; changed: string[]; removed: string[] };

const OTHER_PARTS = [
  ['title', 'the title'],
  ['goal', 'the goal'],
  ['audience', 'who it is for'],
  ['notIncluded', 'what is not included'],
  ['stillOpen', 'what is still open'],
] as const;

export function findPageChanges(before: RequirementsPage, after: RequirementsPage): PageChanges {
  const oldRequirements = new Map(before.requirements.map((item) => [item.id, item]));
  const newIds = new Set(after.requirements.map(({ id }) => id));
  const changedRequirements = after.requirements.filter((item) => {
    const old = oldRequirements.get(item.id);
    return old !== undefined && isDifferent(old, item);
  });
  return {
    added: after.requirements.map(({ id }) => id).filter((id) => !oldRequirements.has(id)),
    changed: [
      ...changedRequirements.map(({ id }) => id),
      ...OTHER_PARTS.filter(([part]) => isDifferent(before[part], after[part])).map(
        ([, name]) => name,
      ),
    ],
    removed: [...oldRequirements.keys()].filter((id) => !newIds.has(id)),
  };
}

function isDifferent(before: unknown, after: unknown): boolean {
  return JSON.stringify(before) !== JSON.stringify(after);
}
