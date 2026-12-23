import type { GoalView } from '../../shared/goalView.ts';
import { findElement } from '../dom.ts';

export function showTopBar(goal: GoalView | undefined): void {
  findElement('open-project').textContent = goal?.project ?? '';
  findElement('open-title').textContent = goal?.title ?? 'New idea';
  findElement<HTMLAnchorElement>('watch-in-browser').href = goal ? `/office#${goal.id}` : '/office';
}
