import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isClosed } from './closedFiles.ts';

const NOISY_FOLDERS = [
  'node_modules',
  'bower_components',
  'dist',
  'target',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.next',
  '.cache',
];

export type FoundEntry = { path: string; kind: 'file' | 'folder' | 'closed' | 'notOpened' };

export async function* walkFolder(
  folder: string,
  startPath: string,
  signal: AbortSignal,
): AsyncGenerator<FoundEntry> {
  const waitingFolders = [startPath];
  while (true) {
    const folderPath = waitingFolders.shift();
    if (folderPath === undefined) return;
    if (signal.aborted) return;
    const children = await readdir(join(folder, folderPath), { withFileTypes: true }).catch(
      () => null,
    );
    if (!children) {
      yield { path: folderPath, kind: 'notOpened' };
      continue;
    }
    for (const child of children) {
      const path = folderPath === '.' ? child.name : `${folderPath}/${child.name}`;
      const kind = findKind(path, child);
      if (kind === 'folder') waitingFolders.push(path);
      yield { path, kind };
    }
  }
}

function findKind(path: string, child: Dirent): FoundEntry['kind'] {
  if (isClosed(path)) return 'closed';
  if (child.isDirectory()) {
    return NOISY_FOLDERS.includes(child.name.toLowerCase()) ? 'notOpened' : 'folder';
  }
  return child.isFile() ? 'file' : 'notOpened';
}
