import {
  type AppSetup,
  describeStart,
  findAppNameProblem,
  type FoundSetup,
  MAX_APP_NAME_LENGTH,
  MAX_APP_SETUP_LENGTH,
} from '../../shared/apps.ts';
import { chooseFolder } from '../commands.ts';
import { createElement } from '../dom.ts';
import { createFilledFields } from '../pageParts.ts';
import { findAppSetups } from '../requests.ts';
import { connectApp } from './settingsRequests.ts';
import { createTextField } from './textField.ts';

export function createAppFinder(
  folder: string | null,
  showConnectedApp: (name: string) => Promise<void>,
): HTMLElement {
  let cardCount = 0;
  const cards = createElement('ul', { className: 'found-apps' });
  const problems = createElement('ul', { className: 'skill-problems', role: 'status' });
  const setup = createTextField(
    'app-setup',
    'Connect an app',
    'Paste its address, its setup for Claude Code, or a line that starts with "claude mcp add". You find it on the website of the app, often under "MCP". Don\'t paste a key: put it in the .env file and write its name here, such as ${GITHUB_TOKEN}.',
    createElement('textarea', {
      rows: 3,
      maxLength: MAX_APP_SETUP_LENGTH,
      placeholder: 'https://learn.microsoft.com/api/mcp',
      spellcheck: false,
    }),
  );
  const readButton = createButton('Next', async () => {
    const text = setup.readText();
    if (text === '') return setup.showProblem('Paste something first.');
    await findSetups({ text });
  });
  const folderButton = createButton('Take them from a folder', async () => {
    const chosen = await chooseFolder(folder ?? '');
    if (!chosen.ok) return showProblems([chosen.message]);
    if (chosen.value.folder !== null) await findSetups({ folder: chosen.value.folder });
  });
  folderButton.title = 'Choose a project folder with a .mcp.json file';
  if (folder !== null) void findSetups({ folder });
  return createElement(
    'div',
    { className: 'app-finder' },
    setup.element,
    createElement('div', { className: 'button-row' }, readButton, folderButton),
    problems,
    cards,
  );

  async function findSetups(source: { text: string } | { folder: string }): Promise<void> {
    const reply = await findAppSetups(source);
    if (!reply.ok) return showProblems([reply.message]);
    showProblems(reply.value.problems);
    cards.replaceChildren(...reply.value.found.map(createFoundCard));
    cards.querySelector<HTMLElement>('input')?.focus();
    cards.scrollIntoView({ block: 'nearest' });
  }

  function createFoundCard({ setup: foundSetup, notes }: FoundSetup): HTMLElement {
    cardCount += 1;
    return createSetupCard(`found-app-${cardCount}`, foundSetup, notes, async (name) => {
      await showConnectedApp(name);
      if (cards.childElementCount === 0) setup.clear();
    });
  }

  function showProblems(texts: string[]): void {
    problems.replaceChildren(...texts.map((textContent) => createElement('li', { textContent })));
  }
}

function createSetupCard(
  id: string,
  setup: AppSetup,
  notes: string[],
  showConnected: (name: string) => Promise<void>,
): HTMLElement {
  const { folder, program, address } = setup;
  const values = program?.variables ?? address?.headers ?? [];
  const name = createTextField(
    id,
    'Name',
    '',
    createElement('input', { type: 'text', maxLength: MAX_APP_NAME_LENGTH, value: setup.name }),
  );
  const status = createElement('p', { className: 'form-problem', role: 'status' });
  const connectButton = createButton('Connect', async () => {
    const typedName = name.readText();
    const nameProblem = findAppNameProblem(typedName);
    if (nameProblem) return name.showProblem(nameProblem);
    status.textContent = '';
    connectButton.textContent = 'Connecting. The first time can take a minute';
    const reply = await connectApp({ ...setup, name: typedName });
    connectButton.textContent = 'Connect';
    if (!reply.ok) {
      status.textContent = reply.message;
      return;
    }
    card.remove();
    await showConnected(typedName);
  });
  connectButton.classList.add('button-main');
  const card: HTMLElement = createElement(
    'li',
    { className: 'install-question' },
    name.element,
    createElement('p', {
      textContent: program ? 'This program starts on this computer:' : 'Agents reach the app here:',
    }),
    createElement('pre', { className: 'code-box', textContent: describeStart(setup) }),
    values.length > 0 &&
      createElement('p', { textContent: program ? 'It gets these values:' : 'It gets these headers:' }),
    values.length > 0 &&
      createFilledFields(values.map(({ name: label, value }) => ({ label, text: value }))),
    folder !== undefined &&
      createElement('p', { textContent: `Only sessions in ${folder} can use it.` }),
    ...notes.map((textContent) => createElement('p', { className: 'engine-match', textContent })),
    createElement('p', {
      className: 'quiet',
      textContent: program
        ? 'A program can do everything that you can do on this computer. Connect only apps that you trust.'
        : 'What an agent writes to this app goes to this address. Connect only apps that you trust.',
    }),
    createElement(
      'div',
      { className: 'button-row' },
      connectButton,
      createButton('Cancel', () => card.remove()),
    ),
    status,
  );
  return card;
}

function createButton(
  textContent: string,
  press: () => void | Promise<void>,
): HTMLButtonElement {
  const button = createElement('button', { type: 'button', className: 'button', textContent });
  button.addEventListener('click', async () => {
    if (button.ariaDisabled === 'true') return;
    button.ariaDisabled = 'true';
    await press();
    button.ariaDisabled = 'false';
  });
  return button;
}
