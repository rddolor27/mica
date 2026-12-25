import { MAX_SKILL_INSTRUCTIONS_LENGTH } from '../../shared/skills.ts';
import { showLines } from '../folderWork/lookTools.ts';
import { readAsText } from '../folderWork/readableFile.ts';
import { findPlace } from '../folderWork/workFolder.ts';
import { fail, succeed, type Tool, type ToolOutcome } from '../toolParts.ts';
import { type Skill, SKILL_FILE_NAME } from './skillShelf.ts';

const MAX_LIST_CHARACTERS = 12_000;

export type RunSkills = { chosen: Skill[]; offered: Skill[] };

export function listOfferedSkills(offered: Skill[]): string {
  const roomForEach = Math.floor(MAX_LIST_CHARACTERS / offered.length);
  return offered
    .map(({ name, description, isFromFolder }) => {
      const origin = isFromFolder ? ' (from a file in the folder)' : '';
      return `${name}${origin}: ${description.replace(/\s+/g, ' ').slice(0, roomForEach)}`;
    })
    .join('\n');
}

export function writeSkillText({ name, instructions }: Skill): string {
  const text = instructions.slice(0, MAX_SKILL_INSTRUCTIONS_LENGTH).toWellFormed();
  const end =
    text.length < instructions.length
      ? `\n\n(Only the start is here. The rest is in ${SKILL_FILE_NAME} of this skill.)`
      : '';
  return `Name: ${name}\n\n${text}${end}`;
}

export function describeOtherFiles(
  { name, folder, otherFiles }: Skill,
  canRunCommands: boolean,
): string {
  if (otherFiles.length === 0) return '';
  const readHint = `Other files of the skill ${name}: ${otherFiles.join(', ')}. Read one with use_skill and "file" when you need it.`;
  return canRunCommands
    ? `${readHint} They are in the folder ${folder}. To run a program from there, use run_command with its full path.`
    : `${readHint} You can't run programs here.`;
}

export function createUseSkill(skills: Skill[], canRunCommands: boolean): Tool {
  return {
    name: 'use_skill',
    description:
      'Open a skill from your list of skills. Returns how to do that kind of work. Open it before you start on the part that it is for. With "file", it returns another file of that skill, such as an example or a form.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, description: 'The name of the skill in the list.' },
        file: {
          type: 'string',
          minLength: 1,
          description: 'The path of another file in the skill. Leave it out to open the skill itself.',
        },
        firstLine: {
          type: 'integer',
          minimum: 1,
          description: 'The line of the file to start at, to read the next part of a long file.',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    async execute(input, { record }) {
      const { name, file, firstLine = 1 } = input as {
        name: string;
        file?: string;
        firstLine?: number;
      };
      const skill = skills.find((known) => known.name === name);
      if (!skill) {
        const names = skills.map((known) => known.name).join(', ');
        return fail(`There is no skill ${name}. You have: ${names}.`);
      }
      const outcome =
        file === undefined
          ? succeed(
              [writeSkillText(skill), describeOtherFiles(skill, canRunCommands)]
                .filter((part) => part !== '')
                .join('\n\n'),
            )
          : await readSkillFile(skill, file, firstLine);
      if (outcome.status === 'finished' && outcome.succeeded) {
        const data = { name, openedBy: 'agent' as const, fileName: file ?? null };
        record({ type: 'skill.opened', data });
      }
      return outcome;
    },
  };
}

async function readSkillFile(
  { folder }: Skill,
  givenPath: string,
  firstLine: number,
): Promise<ToolOutcome> {
  const place = findPlace(folder, givenPath);
  if (!place.ok) return fail(place.message);
  const file = await readAsText(place);
  return file.ok ? showLines(place.path, file.text, firstLine) : fail(file.message);
}
