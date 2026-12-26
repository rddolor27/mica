import { lstatSync, readFileSync } from 'node:fs';
import { platform } from 'node:os';
import { basename, delimiter, dirname, extname, join } from 'node:path';

const START_SCRIPT_TARGET = /["=]%~?dp0%?\\?([^"%]+\.(?:exe|[cm]?js))"/gi;

export type Program = { file: string; firstArguments: string[] };

export function findProgram(command: string): Program | null {
  const folders = (process.env.PATH ?? '').split(delimiter).filter(Boolean);
  for (const folder of folders) {
    const program = findInFolder(folder, command);
    if (program) return program;
  }
  return null;
}

export function findProgramAt(path: string): Program | null {
  return findInFolder(dirname(path), basename(path));
}

function findInFolder(folder: string, command: string): Program | null {
  const filePath = join(folder, command);
  if (platform() !== 'win32') return startFile(filePath);
  switch (extname(command).toLowerCase()) {
    case '.exe':
      return startFile(filePath);
    case '.cmd':
    case '.bat':
      return readStartScript(filePath);
    default:
      return startFile(`${filePath}.exe`) ?? readStartScript(`${filePath}.cmd`);
  }
}

function readStartScript(filePath: string): Program | null {
  if (!isThere(filePath)) return null;
  const targets = [...readFileSync(filePath, 'utf8').matchAll(START_SCRIPT_TARGET)];
  const target = targets.at(-1)?.[1];
  return target ? startFile(join(dirname(filePath), target)) : null;
}

function startFile(filePath: string): Program | null {
  if (!isThere(filePath)) return null;
  return /^\.[cm]?js$/.test(extname(filePath))
    ? { file: process.execPath, firstArguments: [filePath] }
    : { file: filePath, firstArguments: [] };
}

function isThere(filePath: string): boolean {
  return lstatSync(filePath, { throwIfNoEntry: false }) !== undefined;
}
