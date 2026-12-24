import type { FolderAction } from './events.ts';

export function describeAction(action: FolderAction): string {
  if (action.kind === 'runCommand') return `run ${action.command}`;
  return `${action.isNew ? 'make' : 'change'} ${action.path}`;
}
