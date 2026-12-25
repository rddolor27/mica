import {
  type Dirent,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import {
  type AddedSkills,
  createSkillName,
  findSkillNameProblem,
  MAX_OWN_SKILLS,
  type OwnSkill,
  type SkillChanges,
  type SkillChoice,
  type SkillDraft,
  type SkillsInfo,
} from '../../shared/skills.ts';
import { isClosed } from '../folderWork/closedFiles.ts';
import { readTextFileAtOnce } from '../folderWork/textFile.ts';
import { walkFolder } from '../folderWork/walkFolder.ts';
import {
  describeFileProblem,
  findPlace,
  findWorkFolder,
  refuse,
  type Refusal,
} from '../folderWork/workFolder.ts';
import type { CommandResult } from '../requirementsFlow.ts';
import { parseSkillFile, type SkillFile, writeSkillFile } from './skillFile.ts';

export const SKILL_FILE_NAME = 'SKILL.md';

const SKILL_FOLDERS_IN_WORK_FOLDER = ['.agents/skills', '.claude/skills'];
const MAX_OTHER_FILES = 100;
const MAX_LOOKED_AT = 20_000;
const MAX_COPIED_FILES = 500;
const MAX_COPIED_BYTES = 20_000_000;
const COPY_LIMIT_MS = 60_000;

export type Skill = OwnSkill & Pick<SkillFile, 'header'> & { folder: string; isFromFolder: boolean };

type FoundSkills = { skills: Skill[]; problems: string[] };

export class SkillShelf {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  readInfo(): SkillsInfo {
    const { skills, problems } = this.#readOwnSkills();
    return {
      skills: skills.map(({ name, description, instructions, otherFiles, startsOnlyByOwner }) => ({
        name,
        description,
        instructions,
        otherFiles,
        startsOnlyByOwner,
      })),
      problems,
    };
  }

  listSkills(workFolder: string | null): Skill[] {
    const inWorkFolder = workFolder === null ? [] : readSkillsInWorkFolder(workFolder);
    return keepFirstOfEachName([...this.#readOwnSkills().skills, ...inWorkFolder]).skills;
  }

  listChoices(typedFolder: string): SkillChoice[] {
    const found = findWorkFolder(typedFolder);
    return this.listSkills(found.ok ? found.folder : null).map(
      ({ name, description, isFromFolder }) => ({ name, description, isFromFolder }),
    );
  }

  save({ drafts, removedNames }: SkillChanges): CommandResult {
    const { skills } = this.#readOwnSkills();
    const replacedNames = [...removedNames, ...drafts.map(({ oldName }) => oldName)];
    const allNames = [
      ...skills.map(({ name }) => name).filter((name) => !replacedNames.includes(name)),
      ...drafts.map(({ name }) => name),
    ];
    for (const draft of drafts) {
      const message =
        findSkillNameProblem(draft.name, allNames) ??
        this.#findPlaceProblem(draft, skills, removedNames);
      if (message) return { ok: false, message };
    }
    if (allNames.length > MAX_OWN_SKILLS) return refuseMoreSkills();
    try {
      for (const { folder } of skills.filter(({ name }) => removedNames.includes(name))) {
        rmSync(folder, { recursive: true });
      }
      for (const draft of drafts) this.#write(draft, findSkill(skills, draft.oldName));
      return { ok: true };
    } catch (error) {
      return { ok: false, message: describeFileProblem('The folder of a skill', error) };
    }
  }

  async addFrom(typedFolder: string): Promise<({ ok: true } & AddedSkills) | Refusal> {
    const found = findWorkFolder(typedFolder);
    if (!found.ok) return found;
    const signal = AbortSignal.timeout(COPY_LIMIT_MS);
    const paths = await findSkillPaths(found.folder, signal);
    if (paths.length === 0) {
      return refuse(
        `There is no ${SKILL_FILE_NAME} in ${found.folder}. A ready-made skill is a folder with that file in it.`,
      );
    }
    const added: AddedSkills = { addedNames: [], problems: [] };
    for (const path of paths) {
      const outcome = await this.#addSkill(join(found.folder, path), signal);
      if (outcome.ok) added.addedNames.push(outcome.name);
      added.problems.push(...(outcome.ok ? outcome.notes : [outcome.message]));
    }
    return { ok: true, ...added };
  }

  #readOwnSkills(): FoundSkills {
    const found = readSkillsIn(this.#folder, false);
    const { skills, problems } = keepFirstOfEachName(found.skills);
    return { skills, problems: [...found.problems, ...problems] };
  }

  #findPlaceProblem(
    { name, oldName }: SkillDraft,
    skills: Skill[],
    removedNames: string[],
  ): string | null {
    const folder = join(this.#folder, name);
    const owner = skills.find((skill) => skill.folder.toLowerCase() === folder.toLowerCase());
    const isFree =
      !existsSync(folder) ||
      (owner !== undefined && (owner.name === oldName || removedNames.includes(owner.name)));
    return isFree ? null : `There is already a folder ${folder}. Choose another name.`;
  }

  #write({ name, description, instructions }: SkillDraft, oldSkill: Skill | undefined): void {
    const folder = join(this.#folder, name);
    if (oldSkill && oldSkill.folder !== folder) renameSync(oldSkill.folder, folder);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, SKILL_FILE_NAME),
      writeSkillFile({ name, description, instructions }, oldSkill?.header ?? []),
    );
  }

  async #addSkill(
    source: string,
    signal: AbortSignal,
  ): Promise<{ ok: true; name: string; notes: string[] } | Refusal> {
    const read = readSkill(source, false);
    if (!read.ok) return read;
    const { name } = read.skill;
    const { skills } = this.#readOwnSkills();
    const target = join(this.#folder, name);
    if (findSkill(skills, name) || existsSync(target)) {
      return refuse(`You already have a skill ${name}. Remove it first if you want the new one.`);
    }
    if (skills.length >= MAX_OWN_SKILLS) return refuseMoreSkills();
    const unfinished = join(this.#folder, `.new-${name}`);
    rmSync(unfinished, { recursive: true, force: true });
    try {
      const copied = await copySkill(name, source, unfinished, signal);
      if (!copied.ok) return copied;
      renameSync(unfinished, target);
      return { ok: true, name, notes: copied.notes };
    } catch (error) {
      return refuse(describeFileProblem(`The skill ${name}`, error));
    } finally {
      rmSync(unfinished, { recursive: true, force: true });
    }
  }
}

function refuseMoreSkills(): Refusal {
  return refuse(`Mica can keep ${MAX_OWN_SKILLS} skills. Remove one first.`);
}

function findSkill(skills: Skill[], wantedName: string | undefined): Skill | undefined {
  return skills.find(({ name }) => name === wantedName);
}

function keepFirstOfEachName(skills: Skill[]): FoundSkills {
  const kept = new Map<string, Skill>();
  const problems: string[] = [];
  for (const skill of skills) {
    const first = kept.get(skill.name);
    if (first) problems.push(`${basename(skill.folder)}: ${basename(first.folder)} has the same name.`);
    else kept.set(skill.name, skill);
  }
  return { skills: [...kept.values()], problems };
}

function readSkillsInWorkFolder(workFolder: string): Skill[] {
  return SKILL_FOLDERS_IN_WORK_FOLDER.flatMap((path) => {
    const place = findPlace(workFolder, path);
    return place.ok ? readSkillsIn(place.fullPath, true).skills : [];
  });
}

function readSkillsIn(folder: string, isFromFolder: boolean): FoundSkills {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return { skills: [], problems: [] };
  const found: FoundSkills = { skills: [], problems: [] };
  for (const child of readdirSync(folder, { withFileTypes: true })) {
    const skillFolder = join(folder, child.name);
    if (!isSkillFolder(child, skillFolder)) continue;
    const read = readSkill(skillFolder, isFromFolder);
    if (read.ok) found.skills.push(read.skill);
    else found.problems.push(read.message);
  }
  return found;
}

function isSkillFolder(child: Dirent, folder: string): boolean {
  return (
    child.isDirectory() &&
    !child.name.startsWith('.') &&
    existsSync(join(folder, SKILL_FILE_NAME))
  );
}

function readSkill(folder: string, isFromFolder: boolean): { ok: true; skill: Skill } | Refusal {
  const folderName = basename(folder);
  const place = findPlace(folder, SKILL_FILE_NAME);
  const read = place.ok ? readTextFileAtOnce(place) : place;
  const parsed = read.ok ? parseSkillFile(read.text) : read;
  if (!parsed.ok) return refuse(`${folderName}: ${parsed.message}`);
  const name = createSkillName(parsed.file.name || folderName);
  if (name === '') return refuse(`${folderName}: its name has no letters or numbers.`);
  return {
    ok: true,
    skill: { ...parsed.file, name, folder, isFromFolder, otherFiles: listOtherFiles(folder) },
  };
}

function listOtherFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll(sep, '/'))
    .filter((path) => path !== SKILL_FILE_NAME && !isClosed(path))
    .toSorted()
    .slice(0, MAX_OTHER_FILES);
}

async function findSkillPaths(folder: string, signal: AbortSignal): Promise<string[]> {
  const paths: string[] = [];
  let lookedAt = 0;
  for await (const { path, kind } of walkFolder(folder, '.', signal)) {
    lookedAt += 1;
    if (lookedAt > MAX_LOOKED_AT) break;
    if (kind !== 'file' || basename(path) !== SKILL_FILE_NAME) continue;
    const skillPath = dirname(path);
    const isPartOfAnother = paths.some(
      (outer) => outer === '.' || skillPath.startsWith(`${outer}/`),
    );
    if (!isPartOfAnother) paths.push(skillPath);
  }
  return paths;
}

async function copySkill(
  name: string,
  source: string,
  target: string,
  signal: AbortSignal,
): Promise<{ ok: true; notes: string[] } | Refusal> {
  const notes: string[] = [];
  let fileCount = 0;
  let byteCount = 0;
  for await (const { path, kind } of walkFolder(source, '.', signal)) {
    if (kind === 'closed') notes.push(`${name}: ${path} was left out, because it may hold keys.`);
    if (kind !== 'file') continue;
    const sourcePath = join(source, path);
    fileCount += 1;
    byteCount += (await stat(sourcePath)).size;
    if (fileCount > MAX_COPIED_FILES || byteCount > MAX_COPIED_BYTES) {
      return refuse(
        `${name} is too big. A skill can have ${MAX_COPIED_FILES} files and ${MAX_COPIED_BYTES / 1_000_000} MB.`,
      );
    }
    await mkdir(dirname(join(target, path)), { recursive: true });
    await copyFile(sourcePath, join(target, path));
  }
  return signal.aborted ? refuse(`${name}: copying took too long.`) : { ok: true, notes };
}
