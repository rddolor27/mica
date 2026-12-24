import type { ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import { startProgram } from '../programs.ts';
import { findSchemaProblem, type JsonSchema } from '../schema.ts';

const SETTINGS_FILE = join(import.meta.dirname, 'browsers.json');
const START_LIMIT_MS = 30_000;
const RETRY_DELAY_MS = 100;

const text: JsonSchema = { type: 'string', minLength: 1 };

const settingsSchema: JsonSchema = {
  type: 'object',
  properties: {
    programs: {
      type: 'array',
      items: {
        type: 'object',
        properties: { platform: text, startFolders: { type: 'array', items: text }, file: text },
        required: ['platform', 'startFolders', 'file'],
        additionalProperties: false,
      },
    },
    arguments: { type: 'array', items: text },
    sourceUrl: text,
    checkedOn: text,
  },
  required: ['programs', 'arguments', 'sourceUrl', 'checkedOn'],
  additionalProperties: false,
};

type BrowserSettings = {
  programs: { platform: string; startFolders: string[]; file: string }[];
  arguments: string[];
};

export type StartedBrowser = {
  ok: true;
  child: ChildProcess;
  address: string;
  devToolsAddress: string;
};

export async function startBrowser(
  gateAddress: string,
  sessionFolder: string,
  keepTrack: (child: ChildProcess) => void,
  signal: AbortSignal,
): Promise<StartedBrowser | Refusal> {
  const settings = readSettings();
  const file = findBrowserFile(settings);
  if (!file) return refuse('Mica found no Google Chrome and no Microsoft Edge on this computer.');
  const profileFolder = join(sessionFolder, 'profile');
  const child = startProgram({
    file,
    arguments: settings.arguments.map((value) =>
      value.replace('{profileFolder}', profileFolder).replace('{gateAddress}', gateAddress),
    ),
    folder: sessionFolder,
  });
  keepTrack(child);
  child.on('error', leaveReasonToTimeLimit);
  child.stdin.end();
  child.stdout.resume();
  child.stderr.resume();

  const lastTryMs = Date.now() + START_LIMIT_MS;
  while (Date.now() < lastTryMs) {
    signal.throwIfAborted();
    const [port, path] = await readLines(join(profileFolder, 'DevToolsActivePort'));
    if (port && path) {
      const host = `127.0.0.1:${port}`;
      return { ok: true, child, address: `http://${host}`, devToolsAddress: `ws://${host}${path}` };
    }
    await wait(RETRY_DELAY_MS, undefined, { signal });
  }
  return refuse('The browser did not start in time.');
}

function readSettings(): BrowserSettings {
  const settings: unknown = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'));
  const problem = findSchemaProblem(settings, settingsSchema, SETTINGS_FILE);
  if (problem) throw new Error(problem);
  return settings as BrowserSettings;
}

function findBrowserFile({ programs }: BrowserSettings): string | undefined {
  return programs
    .filter((program) => program.platform === platform())
    .flatMap(({ startFolders, file }) =>
      startFolders.flatMap((name) => {
        const folder = process.env[name];
        return folder ? [join(folder, file)] : [];
      }),
    )
    .find((file) => existsSync(file));
}

async function readLines(filePath: string): Promise<string[]> {
  try {
    return (await readFile(filePath, 'utf8')).split('\n').map((line) => line.trim());
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

function leaveReasonToTimeLimit(): void {}
