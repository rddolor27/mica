import {
  type AppInfo,
  type AppSignInSetup,
  describeLeftOutTools,
  describeStart,
  needsSignIn,
} from '../../shared/apps.ts';
import { createElement } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { createAppSignIn, createButton } from './appSignIn.ts';
import { createAppToolList } from './appToolList.ts';
import type { ConnectionState } from './connectionRow.ts';
import { createLiveElement } from './liveElement.ts';
import {
  changeApp,
  checkApp,
  removeApp,
  signOutOfApp,
  startAppSignIn,
} from './settingsRequests.ts';

export type AppRow = { element: HTMLLIElement; show(app: AppInfo): void };

export function createAppRow(firstApp: AppInfo, refresh: () => Promise<void>): AppRow {
  const { name, folder } = firstApp;
  const stateText = createElement('span', { className: 'connection-state', role: 'status' });
  const problem = createElement('p', { className: 'form-problem', role: 'status' });
  const leftOutText = createElement('p', { className: 'quiet' });
  const isOn = createElement('input', {
    type: 'checkbox',
    role: 'switch',
    className: 'switch',
    ariaLabel: `Agents can use ${name}`,
    title: 'Agents can use this app',
  });
  isOn.addEventListener('change', () => act(changeApp(name, { isOn: isOn.checked })));
  const checkButton = createButton('Check again', name, async () => {
    showState({ look: 'waiting', label: 'Connecting' });
    await act(checkApp(name));
  });
  const removal = createRemoval(name, () => act(removeApp(name)));
  const signInParts = createLiveElement(
    firstApp,
    (app) => createAppSignIn(app, { signIn, signOut: () => act(signOutOfApp(name)) }),
    ({ signIn: facts, address }) => [facts, address?.signIn],
  );
  const toolList = createLiveElement(
    firstApp,
    (app) => createAppToolList(app, (toolUses) => act(changeApp(name, { toolUses }))),
    ({ tools }) => tools.map(({ use, isNew, ...facts }) => facts),
  );
  const element = createElement(
    'li',
    { className: 'connection' },
    createElement('span', {
      className: 'connection-tile',
      ariaHidden: 'true',
      textContent: name.slice(0, 1).toUpperCase(),
    }),
    createElement(
      'div',
      { className: 'connection-text' },
      createElement(
        'p',
        { className: 'connection-name' },
        createElement('strong', { textContent: name }),
        stateText,
      ),
      createElement('p', { className: 'app-start', textContent: describeStart(firstApp) }),
      folder !== undefined &&
        createElement('p', { className: 'quiet', textContent: `Only for sessions in ${folder}.` }),
      problem,
      signInParts.element,
      toolList.element,
      leftOutText,
      removal.question,
    ),
    createElement('div', { className: 'connection-buttons' }, isOn, checkButton, removal.opener),
  );
  return { element, show };

  function show(app: AppInfo): void {
    isOn.checked = app.isOn;
    checkButton.hidden = !app.isOn;
    problem.textContent = app.problem ?? '';
    leftOutText.textContent = describeLeftOutTools(app);
    showState(describeState(app));
    signInParts.show(app);
    toolList.show(app);
  }

  function showState({ look, label }: ConnectionState): void {
    element.dataset.look = look;
    stateText.textContent = label;
  }

  async function signIn(setup?: AppSignInSetup): Promise<void> {
    const changed = setup ? await changeApp(name, { signIn: setup }) : null;
    if (changed && !changed.ok) return showReply(changed);
    const started = await startAppSignIn(name);
    const pageAddress = started.ok ? started.value.pageAddress : null;
    if (pageAddress !== null) window.open(pageAddress, '_blank', 'noopener');
    await showReply(started);
  }

  async function act(request: Promise<Reply<unknown>>): Promise<void> {
    await showReply(await request);
  }

  async function showReply(reply: Reply<unknown>): Promise<void> {
    await refresh();
    if (!reply.ok) problem.textContent = reply.message;
  }
}

function describeState({ isOn, isRunning, problem, signIn, tools }: AppInfo): ConnectionState {
  if (!isOn) return { look: 'off', label: 'Off' };
  if (signIn.state === 'waiting') return { look: 'waiting', label: 'Waiting for you' };
  if (problem !== null) return { look: 'off', label: 'Has a problem' };
  if (needsSignIn(signIn)) return { look: 'off', label: 'Needs your sign-in' };
  if (isRunning) return { look: 'ready', label: 'Connected' };
  return tools.length > 0
    ? { look: 'ready', label: 'Ready' }
    : { look: 'off', label: 'Not connected yet' };
}

function createRemoval(
  name: string,
  remove: () => Promise<void>,
): { opener: HTMLButtonElement; question: HTMLElement } {
  const opener = createButton('Remove', name, () => {
    question.hidden = !question.hidden;
    if (!question.hidden) keepButton.focus();
  });
  const keepButton = createButton('Keep it', name, () => {
    question.hidden = true;
    opener.focus();
  });
  const question = createElement(
    'div',
    { className: 'install-question', hidden: true },
    createElement('p', {
      textContent: `Remove ${name}? Agents can't use it anymore, and your choices for its tools are gone. In the app itself nothing changes.`,
    }),
    createElement(
      'div',
      { className: 'button-row' },
      keepButton,
      createButton('Remove it', name, remove),
    ),
  );
  return { opener, question };
}
