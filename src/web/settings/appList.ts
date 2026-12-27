import type { AppsInfo } from '../../shared/apps.ts';
import { createElement } from '../dom.ts';
import { fetchApps } from '../requests.ts';
import { createAppFinder } from './appFinder.ts';
import { type AppRow, createAppRow } from './appRow.ts';

const SIGN_IN_LOOK_MS = 1500;

export function createAppList(firstInfo: AppsInfo, folder: string | null): HTMLElement {
  const rows = new Map<string, AppRow>();
  const fileProblem = createElement('p', { className: 'form-problem', role: 'status' });
  const signInProblem = createElement('p', { className: 'form-problem', role: 'status' });
  const list = createElement('ul', { className: 'connection-list' });
  let nextLook: number | undefined;
  show(firstInfo);
  return createElement(
    'div',
    {},
    fileProblem,
    signInProblem,
    list,
    createAppFinder(folder, showConnectedApp),
  );

  async function showConnectedApp(name: string): Promise<void> {
    await refresh();
    rows.get(name)?.element.scrollIntoView({ block: 'nearest' });
  }

  async function refresh(): Promise<void> {
    const reply = await fetchApps();
    if (reply.ok) show(reply.value);
  }

  function show({ apps, ...problems }: AppsInfo): void {
    fileProblem.textContent = problems.fileProblem ?? '';
    signInProblem.textContent = problems.signInProblem ?? '';
    for (const [name, { element }] of rows) {
      if (apps.some((app) => app.name === name)) continue;
      element.remove();
      rows.delete(name);
    }
    for (const app of apps) {
      const row = rows.get(app.name) ?? createAppRow(app, refresh);
      row.show(app);
      if (rows.has(app.name)) continue;
      rows.set(app.name, row);
      list.append(row.element);
    }
    list.hidden = apps.length === 0;
    clearTimeout(nextLook);
    if (apps.some(({ signIn }) => signIn.state === 'waiting')) {
      nextLook = window.setTimeout(() => list.isConnected && refresh(), SIGN_IN_LOOK_MS);
    }
  }
}
