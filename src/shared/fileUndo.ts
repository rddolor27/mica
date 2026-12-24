import type { ConversationItem, GoalView, Stage } from './goalView.ts';

export type SavedChange = Extract<ConversationItem, { kind: 'fileChanged' }>;

const STAGES_FOR_UNDO: Stage[] = ['answered', 'paused', 'needsPermission'];

export function listFileChanges({ conversation }: GoalView): SavedChange[] {
  return conversation.filter((item) => item.kind === 'fileChanged');
}

export function findFileChange(goal: GoalView, changeId: string): SavedChange | undefined {
  return listFileChanges(goal).find((change) => change.changeId === changeId);
}

export function findUndoProblem(goal: GoalView, change: SavedChange): string | null {
  if (!STAGES_FOR_UNDO.includes(goal.stage)) {
    return 'The agent is still working. Press Stop first.';
  }
  if (change.isUndone) return 'You already took back this change.';
  if (!change.fingerprints) {
    return 'An older version of Mica saved this change, so it cannot be taken back here.';
  }
  const newest = listFileChanges(goal).findLast(
    ({ path, isUndone }) => path === change.path && !isUndone,
  );
  return newest?.changeId === change.changeId
    ? null
    : `Take back the newer change of ${change.path} first.`;
}
