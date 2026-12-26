import {
  type AppChange,
  type AppInfo,
  type AppSetup,
  type AppsInfo,
  type AppTool,
  type FoundSetups,
  nameAppTool,
  type SavedApp,
} from '../../shared/apps.ts';
import { readTextFileAtOnce } from '../folderWork/textFile.ts';
import { findPlace, findWorkFolder, refuse } from '../folderWork/workFolder.ts';
import { isRecord, type JsonRecord, parseJson } from '../providers/shared/answerParts.ts';
import type { CommandResult } from '../requirementsFlow.ts';
import type { AppConnections } from './appConnections.ts';
import type { AppShelf } from './appShelf.ts';
import { type AppFailure, failApp } from './mcp/appChannel.ts';
import type { AppToolResult } from './mcp/toolResult.ts';
import {
  describeOnlyProblem,
  readSetupFile,
  readSetupText,
  readSetupWords,
} from './setupReader.ts';

const SETUP_FILE_NAME = '.mcp.json';
const CHANGED_TOOL_TEXT =
  'The app changed this tool, so Mica closed it. The owner has to look at it in Settings, under Apps, first.';

export type SetupSource = { text?: string; words?: string[]; folder?: string };

export type UsableTool = { fullName: string; appName: string; tool: AppTool };

export class AppKeeper {
  readonly #shelf: AppShelf;
  readonly #connections: AppConnections;
  readonly #problems = new Map<string, string>();
  readonly #leftOutTools = new Map<string, string[]>();

  constructor(shelf: AppShelf, connections: AppConnections) {
    this.#shelf = shelf;
    this.#connections = connections;
  }

  readInfo(): AppsInfo {
    return {
      apps: this.#shelf.list().map((app) => this.#describeApp(app)),
      fileProblem: this.#shelf.fileProblem,
    };
  }

  findSetups({ text, words, folder = '' }: SetupSource): FoundSetups {
    if (text !== undefined) return readSetupText(text);
    const found = findWorkFolder(folder);
    if (words !== undefined) return readSetupWords(words, found.ok ? found.folder : undefined);
    return found.ok ? findFolderSetups(found.folder) : describeOnlyProblem(found.message);
  }

  async connect(setup: AppSetup): Promise<CommandResult> {
    const added = this.#shelf.add(setup);
    if (added.ok) await this.check(setup.name);
    return added;
  }

  async check(name: string): Promise<CommandResult> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    await this.#connections.close(app.name);
    const failure = await this.#updateTools(app, new AbortController().signal);
    return failure ? refuse(failure.message) : { ok: true };
  }

  async change(name: string, change: AppChange): Promise<CommandResult> {
    const changed = this.#shelf.change(name, change);
    const app = this.#shelf.find(name);
    if (changed.ok && app && !app.isOn) await this.#connections.close(app.name);
    return changed;
  }

  async remove(name: string): Promise<CommandResult> {
    const app = this.#shelf.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    const removed = this.#shelf.remove(name);
    if (!removed.ok) return removed;
    this.#problems.delete(app.name);
    this.#leftOutTools.delete(app.name);
    await this.#connections.close(app.name);
    return removed;
  }

  listUsableTools(folder: string | null, isAlone: boolean): UsableTool[] {
    return this.#shelf
      .list()
      .filter((app) => app.isOn && (app.folder === undefined || isSameFolder(app.folder, folder)))
      .flatMap(({ name, tools }) =>
        tools
          .filter(({ use }) => use === 'free' || (isAlone && use === 'ask'))
          .map((tool) => ({ fullName: nameAppTool(name, tool.name), appName: name, tool })),
      );
  }

  async callTool(
    { appName, tool }: UsableTool,
    input: JsonRecord,
    signal: AbortSignal,
  ): Promise<({ ok: true } & AppToolResult) | AppFailure> {
    const app = this.#shelf.find(appName);
    if (!app) return failApp('refused', 'The owner removed this app.');
    if (!(await this.#connections.hasFreshList(app))) {
      const failure = await this.#updateTools(app, signal);
      if (failure) return failApp('refused', failure.message);
    }
    const known = this.#shelf.find(appName)?.tools.find(({ name }) => name === tool.name);
    if (!known) return failApp('refused', 'The app does not have this tool anymore.');
    if (known.isNew) return failApp('refused', CHANGED_TOOL_TEXT);
    const form = parseJson(known.form);
    const outcome = await this.#connections.callTool(
      app,
      { toolName: tool.name, input, form: isRecord(form) ? form : {} },
      signal,
    );
    if (!outcome.ok && outcome.kind !== 'refused') this.#noteProblem(app.name, outcome);
    return outcome;
  }

  async #updateTools(app: SavedApp, signal: AbortSignal): Promise<AppFailure | null> {
    const listed = await this.#connections.listTools(app, signal);
    this.#noteProblem(app.name, listed);
    if (!listed.ok) return listed;
    this.#leftOutTools.set(app.name, listed.brokenNames);
    const saved = this.#shelf.noteListedTools(app.name, listed.tools);
    return saved.ok ? null : failApp('refused', saved.message);
  }

  #noteProblem(name: string, outcome: { ok: true } | AppFailure): void {
    if (outcome.ok) this.#problems.delete(name);
    else if (outcome.kind !== 'stopped') this.#problems.set(name, outcome.message);
  }

  #describeApp(app: SavedApp): AppInfo {
    return {
      ...app,
      isRunning: this.#connections.isRunning(app),
      problem: this.#problems.get(app.name) ?? null,
      leftOutTools: this.#leftOutTools.get(app.name) ?? [],
    };
  }
}

function findFolderSetups(folder: string): FoundSetups {
  const place = findPlace(folder, SETUP_FILE_NAME);
  if (!place.ok) return describeOnlyProblem(place.message);
  if (!place.exists) return describeOnlyProblem(`There is no ${SETUP_FILE_NAME} in ${folder}.`);
  const file = readTextFileAtOnce(place);
  return file.ok ? readSetupFile(file.text, folder) : describeOnlyProblem(file.message);
}

function isSameFolder(folder: string, otherFolder: string | null): boolean {
  return folder.toLowerCase() === otherFolder?.toLowerCase();
}
