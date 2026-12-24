import { existsSync, readFileSync } from 'node:fs';
import { platform } from 'node:os';
import { delimiter, extname, join } from 'node:path';

const START_SCRIPT_TARGET = /"%~?dp0%?\\?([^"%]+\.(?:exe|[cm]?js))"/gi;

export type Program = { file: string; firstArguments: string[] };

export function findProgram(command: string): Program | null {
  const folders = (process.env.PATH ?? '').split(delimiter).filter(Boolean);
  for (const folder of folders) {
    const program = findInFolder(folder, command);
    if (program) return program;
  }
  return null;
}

function findInFolder(folder: string, command: string): Program | null {
  if (platform() !== 'win32') return startFile(join(folder, command));
  return startFile(join(folder, `${command}.exe`)) ?? readStartScript(folder, `${command}.cmd`);
}

function readStartScript(folder: string, fileName: string): Program | null {
  const filePath = join(folder, fileName);
  if (!existsSync(filePath)) return null;
  const targets = [...readFileSync(filePath, 'utf8').matchAll(START_SCRIPT_TARGET)];
  const target = targets.at(-1)?.[1];
  return target ? startFile(join(folder, target)) : null;
}

function startFile(filePath: string): Program | null {
  if (!existsSync(filePath)) return null;
  return /^\.[cm]?js$/.test(extname(filePath))
    ? { file: process.execPath, firstArguments: [filePath] }
    : { file: filePath, firstArguments: [] };
}
