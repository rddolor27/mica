export const MAX_SKILL_NAME_LENGTH = 64;
export const MAX_SKILL_DESCRIPTION_LENGTH = 1024;
export const MAX_SKILL_INSTRUCTIONS_LENGTH = 40_000;
export const MAX_OWN_SKILLS = 100;

export type SkillContent = { name: string; description: string; instructions: string };

export type OwnSkill = SkillContent & { otherFiles: string[]; startsOnlyByOwner: boolean };

export type SkillsInfo = { skills: OwnSkill[]; problems: string[] };

export type SkillDraft = SkillContent & { oldName?: string };

export type SkillChanges = { drafts: SkillDraft[]; removedNames: string[] };

export type AddedSkills = { addedNames: string[]; problems: string[] };

export type SkillChoice = { name: string; description: string; isFromFolder: boolean };

export type SkillUse = { name: string; openedBy: 'owner' | 'agent'; fileName: string | null };

const CHOSEN_SKILL = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?=\s|$)/i;

export function createSkillName(typedName: string): string {
  return typedName
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_SKILL_NAME_LENGTH)
    .replace(/^-|-$/g, '');
}

export function readChosenSkillName(words: string): string | null {
  return CHOSEN_SKILL.exec(words)?.[1]?.toLowerCase() ?? null;
}

export function findSkillNameProblem(name: string, allNames: string[]): string | null {
  if (name === '' || name !== createSkillName(name)) {
    return 'Give the skill a name with letters or numbers.';
  }
  return allNames.filter((other) => other === name).length > 1
    ? `Another skill has the name ${name} too.`
    : null;
}
