import { setTimeout } from 'node:timers/promises';
import {
  type AppInfo,
  type AppsInfo,
  type AppToolUse,
  describeLeftOutTools,
  describeStart,
  type FoundSetups,
  isSameAppName,
  needsSignIn,
  type StartedSignIn,
} from '../shared/apps.ts';
import { askMica } from './micaConnection.ts';
import { removeControlCodes, WaitingLine } from './screen.ts';

export const APP_HELP = `Apps for agents (MCP), with the same words as in Claude Code:

  mica mcp add <name> <address>
  mica mcp add <name> -- <program and its words>
  mica mcp add-json <name> '<setup>'
  mica mcp get <name>            Show one app and its tools
  mica mcp login <name>          Sign in to an app
  mica mcp logout <name>
  mica mcp remove <name>

Add "--scope project" when only sessions in this folder may use the app.`;

const SIGN_IN_LOOK_MS = 1000;
const USE_LABELS: Record<AppToolUse, string> = { ask: 'asks', free: "doesn't ask", off: 'off' };

type Problem = string | null;

export async function runAppCommand(words: string[]): Promise<Problem> {
  const [commandName = 'list', name = ''] = words;
  if (commandName === 'list') return showApps();
  if (commandName === 'add' || commandName === 'add-json') return addApp(words);
  const command = new Map([
    ['get', showApp],
    ['login', signIn],
    ['logout', signOut],
    ['remove', removeApp],
  ]).get(commandName);
  if (!command) return `Mica has no command "mcp ${commandName}".\n\n${APP_HELP}`;
  return name === '' ? `Which app? Type: mica mcp ${commandName} <name>` : command(name);
}

async function showApps(): Promise<Problem> {
  const reply = await askMica<AppsInfo>('/api/apps');
  if (!reply.ok) return reply.message;
  const { apps, fileProblem, signInProblem } = reply.value;
  if (fileProblem !== null) return fileProblem;
  print(apps.length === 0 ? `No app is connected.\n\n${APP_HELP}` : apps.map(describeApp).join('\n'));
  return signInProblem;
}

async function addApp(words: string[]): Promise<Problem> {
  const reading = await askMica<FoundSetups>('/api/app-setups', { words, folder: process.cwd() });
  if (!reading.ok) return reading.message;
  const [found] = reading.value.found;
  if (!found) return reading.value.problems.join('\n');
  const { setup, notes } = found;
  const waitingLine = new WaitingLine();
  waitingLine.show(`Connecting ${setup.name}`);
  const reply = await askMica('/api/app-connect', setup);
  waitingLine.clear();
  if (!reply.ok) return reply.message;
  for (const note of notes) print(note);
  const app = await findApp(setup.name);
  if (typeof app === 'string') return app;
  if (app.problem !== null) {
    return `${app.name} is saved, but it does not work yet. ${app.problem}`;
  }
  if (needsSignIn(app.signIn)) {
    print(`${app.name} is saved. Now sign in: mica mcp login ${app.name}`);
    return null;
  }
  print(`${describeApp(app)}\nAn agent asks you before it uses a tool. You can change that in Mica, in Settings under Apps.`);
  if (app.signIn.state === 'offered') {
    print(`Some tools may need a sign-in: mica mcp login ${app.name}`);
  }
  return null;
}

async function showApp(name: string): Promise<Problem> {
  const app = await findApp(name);
  if (typeof app === 'string') return app;
  const tools = app.tools.map(({ title, name: toolName, use, isNew }) =>
    `  ${toolName}: ${title} (${isNew ? 'new or changed, look at it in Settings' : USE_LABELS[use]})`,
  );
  const lines = [describeApp(app), app.problem ?? '', ...tools, describeLeftOutTools(app)];
  print(lines.filter((line) => line !== '').join('\n'));
  return null;
}

async function signIn(name: string): Promise<Problem> {
  const app = await findApp(name);
  if (typeof app === 'string') return app;
  const started = await askMica<StartedSignIn>('/api/app-sign-in', { name });
  if (!started.ok) return started.message;
  const { pageAddress } = started.value;
  if (pageAddress === null) {
    return `${app.name} needs a client ID first. Make one on its website, with this return address: ${app.signIn.returnAddress}\nThen give the client ID to Mica, in Settings under Apps.`;
  }
  print(`Open this address in your browser:\n\n${pageAddress}\n`);
  const waitingLine = new WaitingLine();
  waitingLine.show('Waiting for your sign-in');
  const signedIn = await waitForSignIn(name);
  waitingLine.clear();
  if (typeof signedIn === 'string') return signedIn;
  if (signedIn.problem !== null) return signedIn.problem;
  if (signedIn.signIn.state !== 'signedIn') return 'The sign-in was stopped.';
  print(`You are signed in. ${describeApp(signedIn)}`);
  return null;
}

async function waitForSignIn(name: string): Promise<AppInfo | string> {
  while (true) {
    const app = await findApp(name);
    if (typeof app === 'string' || app.signIn.state !== 'waiting') return app;
    await setTimeout(SIGN_IN_LOOK_MS);
  }
}

async function signOut(name: string): Promise<Problem> {
  const reply = await askMica('/api/app-sign-out', { name });
  if (!reply.ok) return reply.message;
  print(`You are signed out of ${name}.`);
  return null;
}

async function removeApp(name: string): Promise<Problem> {
  const reply = await askMica('/api/app-remove', { name });
  if (!reply.ok) return reply.message;
  print(`${name} is removed.`);
  return null;
}

async function findApp(name: string): Promise<AppInfo | string> {
  const reply = await askMica<AppsInfo>('/api/apps');
  if (!reply.ok) return reply.message;
  return (
    reply.value.apps.find((app) => isSameAppName(app.name, name)) ?? `There is no app ${name}.`
  );
}

function describeApp(app: AppInfo): string {
  const { name, folder } = app;
  const place = folder === undefined ? '' : ` (only in ${folder})`;
  return `${name}: ${describeState(app)}${place}, ${describeStart(app)}`;
}

function describeState({ isOn, problem, signIn: facts, tools }: AppInfo): string {
  if (!isOn) return 'off';
  if (problem !== null) return 'has a problem';
  return needsSignIn(facts) ? 'needs your sign-in' : `${tools.length} tools`;
}

function print(text: string): void {
  console.log(removeControlCodes(text));
}
