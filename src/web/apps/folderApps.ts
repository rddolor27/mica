import { isSameAppName } from '../../shared/apps.ts';
import { countOf, createElement } from '../dom.ts';
import { fetchApps, findAppSetups } from '../requests.ts';

export type FolderAppsHint = { element: HTMLElement; showFolder(folder: string): Promise<void> };

export function createFolderAppsHint(): FolderAppsHint {
  const text = createElement('span', {});
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    data: { opensSettings: 'apps' },
  });
  const element = createElement(
    'div',
    { className: 'folder-apps folder-place', role: 'status', hidden: true },
    text,
    button,
  );
  let askedFolder = '';
  return {
    element,
    async showFolder(folder) {
      askedFolder = folder;
      const names = folder.trim() === '' ? [] : await findNewAppNames(folder);
      if (askedFolder !== folder) return;
      element.hidden = names.length === 0;
      button.textContent = names.length === 1 ? 'Look at it' : 'Look at them';
      text.textContent = `This folder has ${countOf(names.length, 'app')} that you can connect: ${names.join(', ')}.`;
      button.dataset.folder = folder;
    },
  };
}

async function findNewAppNames(folder: string): Promise<string[]> {
  const [found, known] = await Promise.all([findAppSetups({ folder }), fetchApps()]);
  if (!found.ok || !known.ok) return [];
  return found.value.found
    .map(({ setup }) => setup.name)
    .filter((name) => !known.value.apps.some((app) => isSameAppName(app.name, name)));
}
