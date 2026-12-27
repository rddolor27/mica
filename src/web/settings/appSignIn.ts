import type { AppInfo, AppSignInSetup } from '../../shared/apps.ts';
import { createElement } from '../dom.ts';
import type { LiveContent } from './liveElement.ts';
import { createTextField } from './textField.ts';

type SignInActions = {
  signIn(setup?: AppSignInSetup): Promise<void>;
  signOut(): Promise<void>;
};

export function createAppSignIn(app: AppInfo, actions: SignInActions): LiveContent<AppInfo> {
  const element = createElement(
    'div',
    { className: 'app-sign-in', hidden: app.signIn.state === 'notNeeded' },
    ...createParts(app, actions),
  );
  return { element, showProgress: () => {} };
}

function createParts(app: AppInfo, { signIn, signOut }: SignInActions): Node[] {
  const { name, address, signIn: facts } = app;
  const clientId = address?.signIn?.clientId;
  if (facts.state === 'notNeeded') return [];
  if (facts.state === 'signedIn') {
    return [
      createText('You are signed in to this app.'),
      createElement('div', { className: 'button-row' }, createButton('Sign out', name, signOut)),
    ];
  }
  if (facts.state === 'waiting') {
    return [
      createText('Finish the sign-in in your browser. Then come back here.'),
      createElement(
        'div',
        { className: 'button-row' },
        createElement('a', {
          href: facts.pageAddress ?? '',
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: 'Open the sign-in page',
        }),
        createButton('Stop', name, signOut),
      ),
    ];
  }
  if (facts.state === 'needsClientId' || clientId !== undefined) {
    return createClientForm(app, clientId ?? '', signIn);
  }
  const isOffered = facts.state === 'offered';
  const createSignInButton = isOffered ? createButton : createMainButton;
  return [
    createText(
      isOffered
        ? 'You can sign in to this app. Some of its tools may need it.'
        : 'Your browser opens the page of the app. Mica never sees your password.',
    ),
    createElement(
      'div',
      { className: 'button-row' },
      createSignInButton('Sign in', name, () => signIn()),
    ),
  ];
}

function createClientForm(
  { name, signIn: { returnAddress, secretName, scopes } }: AppInfo,
  clientId: string,
  signIn: SignInActions['signIn'],
): Node[] {
  const field = createTextField(
    `client-id-${name}`,
    'Client ID',
    '',
    createElement('input', { type: 'text', maxLength: 500, value: clientId, spellcheck: false }),
  );
  const rights = createTextField(
    `rights-${name}`,
    'Rights',
    'Mica asks the app for these. Take out what agents must not do.',
    createElement('textarea', {
      rows: 4,
      value: scopes.join('\n'),
      spellcheck: false,
    }),
  );
  return [
    createText(
      'This app has to know Mica first. Make a client ID on its website, often under "OAuth", and give it this return address:',
    ),
    createElement('pre', { className: 'code-box', textContent: returnAddress }),
    field.element,
    ...(scopes.length > 0 ? [rights.element] : []),
    createText(
      `Did you get a client secret too? Put it in the .env file as ${secretName}, not here. Then close Mica and open it again.`,
    ),
    createElement(
      'div',
      { className: 'button-row' },
      createMainButton('Sign in', name, async () => {
        const typedId = field.readText();
        if (typedId === '') return field.showProblem('Fill in the client ID first.');
        const typedRights = rights.readText();
        if (scopes.length > 0 && typedRights === '') {
          return rights.showProblem('Leave at least one right.');
        }
        await signIn({ clientId: typedId, scopes: typedRights });
      }),
    ),
  ];
}

function createText(textContent: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent });
}

function createMainButton(
  textContent: string,
  appName: string,
  press: () => void | Promise<void>,
): HTMLButtonElement {
  const button = createButton(textContent, appName, press);
  button.classList.add('button-main');
  return button;
}

export function createButton(
  textContent: string,
  appName: string,
  press: () => void | Promise<void>,
): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent,
    ariaLabel: `${textContent}: ${appName}`,
  });
  button.addEventListener('click', async () => {
    if (button.ariaDisabled === 'true') return;
    button.ariaDisabled = 'true';
    await press();
    button.ariaDisabled = 'false';
  });
  return button;
}
