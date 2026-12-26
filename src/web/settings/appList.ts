import type { AppsInfo } from '../../shared/apps.ts';
import { createElement } from '../dom.ts';
import { fetchApps } from '../requests.ts';
import { createAppFinder } from './appFinder.ts';
import { type AppRow, createAppRow } from './appRow.ts';

export function createAppList(firstInfo: AppsInfo, folder: string | null): HTMLElement {
  const rows = new Map<string, AppRow>();
  const fileProblem = createElement('p', { className: 'form-problem', role: 'status' });
  const list = createElement('ul', { className: 'connection-list' });
  show(firstInfo);
  return createElement('div', {}, fileProblem, list, createAppFinder(folder, showConnectedApp));

  async function showConnectedApp(name: string): Promise<void> {
    await refresh();
    rows.get(name)?.element.scrollIntoView({ block: 'nearest' });
  }

  async function refresh(): Promise<void> {
    const reply = await fetchApps();
    if (reply.ok) show(reply.value);
  }

  function show({ apps, fileProblem: problem }: AppsInfo): void {
    fileProblem.textContent = problem ?? '';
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
  }
}
