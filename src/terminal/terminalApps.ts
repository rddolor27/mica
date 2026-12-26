import {
  type AppInfo,
  type AppsInfo,
  type AppToolUse,
  describeLeftOutTools,
  describeStart,
  type FoundSetups,
  isSameAppName,
} from '../shared/apps.ts';
import { askMica } from './micaConnection.ts';
import { removeControlCodes, WaitingLine } from './screen.ts';

export const APP_HELP = `Apps for agents (MCP), with the same words as in Claude Code:

  mica mcp add <name> <address>
  mica mcp add <name> -- <program and its words>
  mica mcp add-json <name> '<setup>'
  mica mcp get <name>            Show one app and its tools
  mica mcp remove <name>

Add "--scope project" when only sessions in this folder may use the app.`;

const USE_LABELS: Record<AppToolUse, string> = { ask: 'asks', free: "doesn't ask", off: 'off' };

type Problem = string | null;

export async function runAppCommand(words: string[]): Promise<Problem> {
  const [commandName = 'list', name = ''] = words;
  if (commandName === 'list') return showApps();
  if (commandName === 'add' || commandName === 'add-json') return addApp(words);
  const command = new Map([
    ['get', showApp],
    ['remove', removeApp],
  ]).get(commandName);
  if (!command) return `Mica has no command "mcp ${commandName}".\n\n${APP_HELP}`;
  return name === '' ? `Which app? Type: mica mcp ${commandName} <name>` : command(name);
}

async function showApps(): Promise<Problem> {
  const reply = await askMica<AppsInfo>('/api/apps');
  if (!reply.ok) return reply.message;
  const { apps, fileProblem } = reply.value;
  if (fileProblem !== null) return fileProblem;
  print(apps.length === 0 ? `No app is connected.\n\n${APP_HELP}` : apps.map(describeApp).join('\n'));
  return null;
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
  print(`${describeApp(app)}\nAn agent asks you before it uses a tool. You can change that in Mica, in Settings under Apps.`);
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
  const { name, folder, isOn, problem, tools } = app;
  const state = isOn ? (problem === null ? `${tools.length} tools` : 'has a problem') : 'off';
  const place = folder === undefined ? '' : ` (only in ${folder})`;
  return `${name}: ${state}${place}, ${describeStart(app)}`;
}

function print(text: string): void {
  console.log(removeControlCodes(text));
}
