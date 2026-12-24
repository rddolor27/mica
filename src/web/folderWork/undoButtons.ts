import { findUndoProblem, listFileChanges, type SavedChange } from '../../shared/fileUndo.ts';
import type { GoalView } from '../../shared/goalView.ts';
import { undoFileChange } from '../commands.ts';
import { createElement } from '../dom.ts';
import { createChangeStep } from './actionView.ts';

export function createUndoableChange(goalId: string, change: SavedChange): HTMLElement {
  const problem = createElement('p', { className: 'form-problem', role: 'alert' });
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Undo',
    title: change.isNew ? 'Remove this new file again' : 'Put the earlier text back',
    ariaLabel: `Undo the change of ${change.path}`,
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    problem.textContent = '';
    const reply = await undoFileChange(goalId, change.changeId);
    button.disabled = false;
    if (!reply.ok) problem.textContent = reply.message;
  });
  return createElement(
    'div',
    { className: 'note change-step', data: { changeId: change.changeId } },
    createChangeStep(change),
    button,
    problem,
  );
}

export function showUndoButtons(conversation: HTMLElement, goal: GoalView): void {
  for (const change of listFileChanges(goal)) {
    const step = conversation.querySelector<HTMLElement>(`[data-change-id='${change.changeId}']`);
    const button = step?.querySelector('button');
    if (!step || !button) continue;
    step.dataset.undone = String(change.isUndone);
    button.hidden = findUndoProblem(goal, change) !== null;
  }
}
