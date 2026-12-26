import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  type AppChange,
  type AppSetup,
  type AppTool,
  canBeFree,
  findAppNameProblem,
  isSameAppName,
  MAX_APPS,
  type SavedApp,
} from '../../shared/apps.ts';
import { refuse } from '../folderWork/workFolder.ts';
import type { CommandResult } from '../requirementsFlow.ts';
import { findSchemaProblem, type JsonSchema, type ObjectSchema } from '../schema.ts';
import type { ListedTool } from './mcp/appConnection.ts';

const text: JsonSchema = { type: 'string' };

const namedValues: JsonSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: { name: { type: 'string', minLength: 1 }, value: text },
    required: ['name', 'value'],
    additionalProperties: false,
  },
};

export const appSignInSchema: JsonSchema = {
  type: 'object',
  properties: {
    clientId: { type: 'string', minLength: 1, maxLength: 500 },
    scopes: { type: 'string', maxLength: 5000 },
  },
  required: [],
  additionalProperties: false,
};

const setupProperties: Record<string, JsonSchema> = {
  name: { type: 'string', minLength: 1 },
  folder: { type: 'string', minLength: 1 },
  program: {
    type: 'object',
    properties: {
      command: { type: 'string', minLength: 1 },
      arguments: { type: 'array', items: text },
      variables: namedValues,
    },
    required: ['command', 'arguments', 'variables'],
    additionalProperties: false,
  },
  address: {
    type: 'object',
    properties: {
      url: { type: 'string', minLength: 1 },
      headers: namedValues,
      signIn: appSignInSchema,
    },
    required: ['url', 'headers'],
    additionalProperties: false,
  },
};

export const appSetupSchema: ObjectSchema = {
  type: 'object',
  properties: setupProperties,
  required: ['name'],
  additionalProperties: false,
};

const appListSchema: JsonSchema = {
  type: 'array',
  maxItems: MAX_APPS,
  items: {
    type: 'object',
    properties: {
      ...setupProperties,
      isOn: { type: 'boolean' },
      tools: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 1 },
            title: text,
            description: text,
            form: text,
            onlyReads: { type: 'boolean' },
            destroys: { type: 'boolean' },
            use: { type: 'string', enum: ['ask', 'free', 'off'] },
            isNew: { type: 'boolean' },
          },
          required: ['name', 'title', 'description', 'form', 'onlyReads', 'destroys', 'use', 'isNew'],
          additionalProperties: false,
        },
      },
    },
    required: ['name', 'isOn', 'tools'],
    additionalProperties: false,
  },
};

export class AppShelf {
  readonly #filePath: string;
  #apps: SavedApp[];
  #fileProblem: string | null;

  constructor(filePath: string) {
    const { apps, problem } = readAppFile(filePath);
    this.#filePath = filePath;
    this.#apps = apps;
    this.#fileProblem = problem;
  }

  get fileProblem(): string | null {
    return this.#fileProblem;
  }

  list(): SavedApp[] {
    return this.#apps;
  }

  find(name: string): SavedApp | undefined {
    return this.#apps.find((app) => isSameAppName(app.name, name));
  }

  add(setup: AppSetup): CommandResult {
    const nameProblem = findAppNameProblem(setup.name);
    if (nameProblem) return refuse(nameProblem);
    if (!setup.program === !setup.address) {
      return refuse('An app needs a program to start or an address, and not both.');
    }
    if (this.find(setup.name)) {
      return refuse(`There is already an app ${setup.name}. Remove it first, or choose another name.`);
    }
    if (this.#apps.length >= MAX_APPS) {
      return refuse(`Mica can keep ${MAX_APPS} apps. Remove one first.`);
    }
    return this.#save([...this.#apps, { ...setup, isOn: true, tools: [] }]);
  }

  remove(name: string): CommandResult {
    return this.#save(this.#apps.filter((app) => !isSameAppName(app.name, name)));
  }

  change(name: string, { isOn, toolUses = [], signIn }: AppChange): CommandResult {
    const app = this.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    const uses = new Map(toolUses.map((toolUse) => [toolUse.name, toolUse.use]));
    const closedTool = app.tools.find((tool) => uses.get(tool.name) === 'free' && !canBeFree(tool));
    if (closedTool) return refuse(`${closedTool.title} can delete or overwrite, so it always asks.`);
    const { address } = app;
    return this.#replace({
      ...app,
      ...(address && signIn && { address: { ...address, signIn } }),
      isOn: isOn ?? app.isOn,
      tools: app.tools.map((tool) => {
        const use = uses.get(tool.name);
        return use === undefined ? tool : { ...tool, use, isNew: false };
      }),
    });
  }

  noteListedTools(name: string, listed: ListedTool[]): CommandResult {
    const app = this.find(name);
    if (!app) return refuse(`There is no app ${name}.`);
    const isFirstList = app.tools.length === 0;
    const tools = listed.map((tool): AppTool => {
      const known = app.tools.find((saved) => saved.name === tool.name);
      if (known && isSameTool(known, tool)) return known;
      return {
        ...tool,
        form: JSON.stringify(tool.form),
        use: isFirstList ? 'ask' : 'off',
        isNew: !isFirstList,
      };
    });
    return isDeepStrictEqual(tools, app.tools) ? { ok: true } : this.#replace({ ...app, tools });
  }

  #replace(changed: SavedApp): CommandResult {
    return this.#save(
      this.#apps.map((app) => (isSameAppName(app.name, changed.name) ? changed : app)),
    );
  }

  #save(apps: SavedApp[]): CommandResult {
    if (this.#fileProblem !== null) return refuse(this.#fileProblem);
    try {
      const newFilePath = `${this.#filePath}.new`;
      writeFileSync(newFilePath, `${JSON.stringify(apps, null, 2)}\n`);
      renameSync(newFilePath, this.#filePath);
    } catch (error) {
      return refuse(`The file with your apps can't be written. ${describeError(error)}`);
    }
    this.#apps = apps;
    return { ok: true };
  }
}

function isSameTool(known: AppTool, { form, ...listed }: ListedTool): boolean {
  const { name, title, description, onlyReads, destroys } = known;
  return (
    isDeepStrictEqual({ name, title, description, onlyReads, destroys }, listed) &&
    isDeepStrictEqual(JSON.parse(known.form), form)
  );
}

function readAppFile(filePath: string): { apps: SavedApp[]; problem: string | null } {
  if (!existsSync(filePath)) return { apps: [], problem: null };
  try {
    const apps: SavedApp[] = JSON.parse(readFileSync(filePath, 'utf8'));
    const problem = findSchemaProblem(apps, appListSchema, 'apps');
    return problem ? describeUnusableFile(filePath, problem) : { apps, problem: null };
  } catch (error) {
    return describeUnusableFile(filePath, describeError(error));
  }
}

function describeUnusableFile(filePath: string, reason: string) {
  return {
    apps: [],
    problem: `Mica can't use the file ${filePath}, so no app is connected. The reason: ${reason}. Repair or delete the file, then open Mica again.`,
  };
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
