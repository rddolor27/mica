import { createFolderAppsHint } from './apps/folderApps.ts';
import { chooseFolder } from './commands.ts';
import { createElement } from './dom.ts';

const FOLDER_PLACE = 'folder';
const WEB_PLACE = 'web';
const KNOWN_FOLDERS_ID = 'known-folders';

export type ChosenPlace = { kind: 'folder'; folder: string } | { kind: 'web' };

export function createPlaceChoice(): HTMLElement {
  return createElement(
    'fieldset',
    { className: 'place-choice', ariaLabel: 'Where the agent works' },
    createElement(
      'div',
      { className: 'choices' },
      createPlace(FOLDER_PLACE, 'In a folder', true),
      createPlace(WEB_PLACE, 'On the web', false),
    ),
    createElement('p', {
      className: 'quiet folder-place',
      textContent:
        'It looks at the files in a folder on this computer. It asks you before it changes a file or runs a command.',
    }),
    createElement('p', {
      className: 'quiet web-place',
      textContent:
        'It uses websites in a browser window of its own. It asks you before it opens a new website, presses a button or fills in a form.',
    }),
  );
}

export function createFolderField(
  knownFolders: string[],
  showProblem: (message: string) => void,
): HTMLElement {
  const input = createElement('input', {
    type: 'text',
    id: 'work-folder',
    value: knownFolders[0] ?? '',
    placeholder: 'Paste the path of the folder',
    title: 'The folder that the agent works in. Clear it to see the ones you used before.',
    ariaLabel: 'Folder',
    spellcheck: false,
  });
  input.setAttribute('list', KNOWN_FOLDERS_ID);
  const appsHint = createFolderAppsHint();
  const showApps = () => void appsHint.showFolder(input.value);
  input.addEventListener('change', showApps);
  showApps();
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Choose folder',
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    showProblem('');
    const reply = await chooseFolder(input.value);
    button.disabled = false;
    if (!reply.ok) return showProblem(reply.message);
    input.value = reply.value.folder ?? input.value;
    showApps();
  });
  return createElement(
    'div',
    { className: 'folder-field folder-place' },
    input,
    button,
    createElement(
      'datalist',
      { id: KNOWN_FOLDERS_ID },
      ...knownFolders.map((folder) => createElement('option', { value: folder })),
    ),
    appsHint.element,
  );
}

export function readChosenPlace(form: HTMLElement): ChosenPlace {
  const place = form.querySelector<HTMLInputElement>("input[name='place']:checked")?.value;
  if (place === WEB_PLACE) return { kind: 'web' };
  const folder = form.querySelector<HTMLInputElement>('#work-folder')?.value ?? '';
  return { kind: 'folder', folder };
}

function createPlace(value: string, label: string, checked: boolean): HTMLElement {
  return createElement(
    'label',
    { className: 'choice' },
    createElement('input', { type: 'radio', name: 'place', value, checked }),
    label,
  );
}
