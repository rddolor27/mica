import type { FilledField } from './events.ts';

export const MAX_APPS = 50;
export const MAX_APP_NAME_LENGTH = 40;
export const MAX_APP_SETUP_LENGTH = 100_000;

export type NamedValue = { name: string; value: string };

export type AppProgram = { command: string; arguments: string[]; variables: NamedValue[] };

export type AppSignInSetup = { clientId?: string; scopes?: string };

export type AppAddress = { url: string; headers: NamedValue[]; signIn?: AppSignInSetup };

export type AppSetup = {
  name: string;
  folder?: string;
  program?: AppProgram;
  address?: AppAddress;
};

export type AppToolUse = 'ask' | 'free' | 'off';

export type AppTool = {
  name: string;
  title: string;
  description: string;
  form: string;
  onlyReads: boolean;
  destroys: boolean;
  use: AppToolUse;
  isNew: boolean;
};

export type SavedApp = AppSetup & { isOn: boolean; tools: AppTool[] };

export type AppSignInState =
  | 'notNeeded'
  | 'offered'
  | 'needed'
  | 'needsClientId'
  | 'waiting'
  | 'signedIn';

export type AppSignIn = {
  state: AppSignInState;
  pageAddress: string | null;
  returnAddress: string;
  secretName: string;
  scopes: string[];
};

export type StartedSignIn = { pageAddress: string | null };

export function needsSignIn({ state }: AppSignIn): boolean {
  return state === 'needed' || state === 'needsClientId';
}

export type AppInfo = SavedApp & {
  isRunning: boolean;
  problem: string | null;
  leftOutTools: string[];
  signIn: AppSignIn;
};

export type AppsInfo = {
  apps: AppInfo[];
  fileProblem: string | null;
  signInProblem: string | null;
};

export type AppChange = {
  isOn?: boolean;
  toolUses?: { name: string; use: AppToolUse }[];
  signIn?: AppSignInSetup;
};

export type FoundSetup = { setup: AppSetup; notes: string[] };

export type FoundSetups = { found: FoundSetup[]; problems: string[] };

export type AppToolLook = {
  appName: string;
  toolName: string;
  title: string;
  onlyReads: boolean;
  destroys: boolean;
};

export type AppAction = { kind: 'useApp' } & AppToolLook & { fields: FilledField[]; reason: string };

export type AppUse = {
  appName: string;
  title: string;
  input: string;
  output: string;
  problem: string | null;
};

const USABLE_NAME = /^[a-z0-9][a-z0-9_-]*$/i;

export function findAppNameProblem(name: string): string | null {
  return USABLE_NAME.test(name) && !name.includes('__') && name.length <= MAX_APP_NAME_LENGTH
    ? null
    : `Give the app a name of up to ${MAX_APP_NAME_LENGTH} letters, numbers, - or _.`;
}

export function isSameAppName(name: string, otherName: string): boolean {
  return name.toLowerCase() === otherName.toLowerCase();
}

export function nameAppTool(appName: string, toolName: string): string {
  return `mcp__${appName}__${toolName}`;
}

export function canBeFree({ destroys }: Pick<AppTool, 'destroys'>): boolean {
  return !destroys;
}

export function describeStart({ program, address }: AppSetup): string {
  if (address) return address.url;
  return [program?.command ?? '', ...(program?.arguments ?? [])].map(quoteWord).join(' ');
}

export function describeLeftOutTools({ leftOutTools }: AppInfo): string {
  return leftOutTools.length === 0
    ? ''
    : `Mica left out these tools, because the app describes them wrongly: ${leftOutTools.join(', ')}.`;
}

function quoteWord(word: string): string {
  return word === '' || /[\s"]/.test(word) ? `"${word.replaceAll('"', '\\"')}"` : word;
}
