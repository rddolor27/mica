import { chooseFolder } from './commands.ts';
import { createElement } from './dom.ts';

const TEAM_WAY = 'team';
const FOLDER_WAY = 'folder';
const WEB_WAY = 'web';
const KNOWN_FOLDERS_ID = 'known-folders';

export type ChosenWay = { kind: 'team' } | { kind: 'folder'; folder: string } | { kind: 'web' };

export function createWayChoice(): HTMLElement {
  return createElement(
    'fieldset',
    { className: 'way-choice', ariaLabel: 'Who works on it' },
    createElement(
      'div',
      { className: 'choices' },
      createWay(TEAM_WAY, 'The team', true),
      createWay(FOLDER_WAY, 'One agent in a folder', false),
      createWay(WEB_WAY, 'One agent on the web', false),
    ),
    createElement('p', {
      className: 'quiet team-way',
      textContent:
        'Say it your own way. The business analyst turns it into requirements, and the team does the work.',
    }),
    createElement('p', {
      className: 'quiet folder-way',
      textContent:
        'The lead looks at the files in a folder on this computer. It asks you before it changes a file or runs a command.',
    }),
    createElement('p', {
      className: 'quiet web-way',
      textContent:
        'The lead uses websites in a browser window of its own. It asks you before it opens a new website, presses a button or fills in a form.',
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
  });
  return createElement(
    'div',
    { className: 'folder-field folder-way' },
    input,
    button,
    createElement(
      'datalist',
      { id: KNOWN_FOLDERS_ID },
      ...knownFolders.map((folder) => createElement('option', { value: folder })),
    ),
  );
}

export function chooseTeamWay(): void {
  const choice = document.querySelector<HTMLInputElement>(`input[name='way'][value='${TEAM_WAY}']`);
  if (choice) choice.checked = true;
}

export function readChosenWay(form: HTMLElement): ChosenWay {
  switch (form.querySelector<HTMLInputElement>("input[name='way']:checked")?.value) {
    case FOLDER_WAY: {
      const folder = form.querySelector<HTMLInputElement>('#work-folder')?.value ?? '';
      return { kind: 'folder', folder };
    }
    case WEB_WAY:
      return { kind: 'web' };
    default:
      return { kind: 'team' };
  }
}

function createWay(value: string, label: string, checked: boolean): HTMLElement {
  return createElement(
    'label',
    { className: 'choice' },
    createElement('input', { type: 'radio', name: 'way', value, checked }),
    label,
  );
}
