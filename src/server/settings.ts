import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { RoleId } from '../shared/events.ts';
import type { Settings, SpendingLimits } from '../shared/settings.ts';
import type { CommandResult } from './requirementsFlow.ts';
import { findSchemaProblem, type ObjectSchema } from './schema.ts';

const DEFAULT_SETTINGS: Settings = {
  roleModels: {},
  limits: { perGoalUsd: 2, perDayUsd: 5 },
  showsOffice: false,
};

export const settingsSchema: ObjectSchema = {
  type: 'object',
  properties: {
    roleModels: {
      type: 'object',
      properties: {
        orchestrator: { type: 'string', minLength: 1 },
        'business-analyst': { type: 'string', minLength: 1 },
        writer: { type: 'string', minLength: 1 },
        qa: { type: 'string', minLength: 1 },
      },
      required: [],
      additionalProperties: false,
    },
    limits: {
      type: 'object',
      properties: { perGoalUsd: { type: 'number' }, perDayUsd: { type: 'number' } },
      required: ['perGoalUsd', 'perDayUsd'],
      additionalProperties: false,
    },
    showsOffice: { type: 'boolean' },
  },
  required: ['roleModels', 'limits', 'showsOffice'],
  additionalProperties: false,
};

type SettingsFile = { settings: Settings; problem: string | null };

export class SettingsStore {
  readonly #filePath: string;
  #settings: Settings;
  #fileProblem: string | null;

  constructor(filePath: string) {
    const { settings, problem } = readSettingsFile(filePath);
    this.#filePath = filePath;
    this.#settings = settings;
    this.#fileProblem = problem;
  }

  read(): Settings {
    return this.#settings;
  }

  findFileProblem(): string | null {
    return this.#fileProblem;
  }

  save(settings: Settings): CommandResult {
    const problem = findLimitsProblem(settings.limits);
    if (problem) return { ok: false, message: problem };
    try {
      const newFilePath = `${this.#filePath}.new`;
      writeFileSync(newFilePath, `${JSON.stringify(settings, null, 2)}\n`);
      renameSync(newFilePath, this.#filePath);
    } catch (error) {
      return { ok: false, message: `The settings file can't be written. ${describeError(error)}` };
    }
    this.#settings = settings;
    this.#fileProblem = null;
    return { ok: true };
  }

  findRoleModelId(roleId: RoleId, defaultModelId: string): string {
    return this.#settings.roleModels[roleId] ?? defaultModelId;
  }
}

function readSettingsFile(filePath: string): SettingsFile {
  if (!existsSync(filePath)) return { settings: DEFAULT_SETTINGS, problem: null };
  try {
    const settings: Settings = {
      showsOffice: DEFAULT_SETTINGS.showsOffice,
      ...JSON.parse(readFileSync(filePath, 'utf8')),
    };
    const problem =
      findSchemaProblem(settings, settingsSchema, 'settings') ??
      findLimitsProblem(settings.limits);
    return problem ? useDefaultSettings(filePath, problem) : { settings, problem: null };
  } catch (error) {
    return useDefaultSettings(filePath, describeError(error));
  }
}

function useDefaultSettings(filePath: string, reason: string): SettingsFile {
  return {
    settings: DEFAULT_SETTINGS,
    problem: `The app can't use the file ${filePath}. The reason: ${reason}.`,
  };
}

function findLimitsProblem({ perGoalUsd, perDayUsd }: SpendingLimits): string | null {
  return perGoalUsd > 0 && perDayUsd > 0 ? null : 'Both spending limits must be more than 0';
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
