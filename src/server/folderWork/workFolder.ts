import { existsSync, lstatSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { isClosed } from './closedFiles.ts';

const UNUSABLE_CHARACTERS = /[<>:"|?*\u0000-\u001f]/;
const DEVICE_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

export type Refusal = { ok: false; message: string };

export type Place = { fullPath: string; path: string; exists: boolean };

export function refuse(message: string): Refusal {
  return { ok: false, message };
}

export function findWorkFolder(typedPath: string): { ok: true; folder: string } | Refusal {
  const path = typedPath
    .trim()
    .replace(/^"(.*)"$/, '$1')
    .trim();
  if (path === '') return refuse('Choose a folder first.');
  if (!isAbsolute(path)) {
    return refuse('Give the full path of the folder. In Explorer, click the address bar and copy it.');
  }
  try {
    if (!statSync(path).isDirectory()) return refuse(`${path} is a file. Give the folder it is in.`);
    const folder = realpathSync.native(path);
    return holdsEverything(folder)
      ? refuse(`${folder} holds all your files. Choose one folder in it.`)
      : { ok: true, folder };
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}

export function findPlace(folder: string, givenPath: string): ({ ok: true } & Place) | Refusal {
  if (!existsSync(folder)) {
    return refuse('The folder of this work is not there anymore. Tell the owner.');
  }
  const wantedPath = resolve(folder, givenPath);
  if (!isInside(folder, wantedPath)) {
    return refuse(`${givenPath} is outside the folder. You can only use paths in the folder.`);
  }
  if (relative(folder, wantedPath).split(sep).some(isUnusableName)) {
    return refuse(`${givenPath} is not a usable file name.`);
  }
  try {
    const { fullPath, exists } = findRealPath(wantedPath);
    if (!isInside(folder, fullPath)) {
      return refuse(`${givenPath} is a link to a place outside the folder, so it stays closed.`);
    }
    const path = relative(folder, fullPath).replaceAll(sep, '/') || '.';
    if (isClosed(path)) {
      return refuse(
        `${path} stays closed for you, because files like it hold keys, passwords or the inner data of Git. Go on without it, and tell the owner if you need something from it.`,
      );
    }
    return { ok: true, fullPath, path, exists };
  } catch (error) {
    return refuse(describeFileProblem(givenPath, error));
  }
}

export function describeFileProblem(path: string, error: unknown): string {
  const { code, message } = error as NodeJS.ErrnoException;
  switch (code) {
    case 'ENOENT':
    case 'ENOTDIR':
      return `There is no ${path}.`;
    case 'EACCES':
    case 'EPERM':
      return `This computer does not allow opening ${path}.`;
    case 'EBUSY':
      return `Another program is using ${path}. Close it there first.`;
    default:
      return `${path} cannot be opened: ${message}`;
  }
}

function holdsEverything(folder: string): boolean {
  return folder === parse(folder).root || isInside(folder, homedir());
}

function isInside(folder: string, path: string): boolean {
  const way = relative(folder, path);
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

function isUnusableName(name: string): boolean {
  return UNUSABLE_CHARACTERS.test(name) || DEVICE_NAME.test(name) || /[. ]$/.test(name);
}

function findRealPath(path: string): { fullPath: string; exists: boolean } {
  if (lstatSync(path, { throwIfNoEntry: false })) {
    return { fullPath: realpathSync.native(path), exists: true };
  }
  const parent = dirname(path);
  if (parent === path) return { fullPath: path, exists: false };
  return { fullPath: join(findRealPath(parent).fullPath, basename(path)), exists: false };
}
