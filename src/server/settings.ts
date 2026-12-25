import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isOwnAgent } from '../shared/agents.ts';
import type { RoleId } from '../shared/events.ts';
import { DEFAULT_MAIN_COLOUR, MAIN_COLOURS } from '../shared/mainColours.ts';
import {
  findAgentNameProblem,
  MAX_AGENT_INSTRUCTIONS_LENGTH,
  MAX_AGENT_NAME_LENGTH,
  MAX_JOB_LENGTH,
  MAX_OWN_AGENTS,
} from '../shared/ownAgents.ts';
import { MAX_PROJECT_NAME_LENGTH } from '../shared/projects.ts';
import type { Settings, SpendingLimits } from '../shared/settings.ts';
import type { CommandResult } from './requirementsFlow.ts';
import { findSchemaProblem, type ObjectSchema } from './schema.ts';

const DEFAULT_SETTINGS: Settings = {
  roleModels: {},
  ownAgents: [],
  limits: { perGoalUsd: 2, perDayUsd: 5 },
  mainColour: DEFAULT_MAIN_COLOUR.id,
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
    ownAgents: {
      type: 'array',
      maxItems: MAX_OWN_AGENTS,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1, maxLength: MAX_AGENT_NAME_LENGTH },
          job: { type: 'string', minLength: 1, maxLength: MAX_JOB_LENGTH },
          instructions: { type: 'string', maxLength: MAX_AGENT_INSTRUCTIONS_LENGTH },
          modelId: { type: 'string', minLength: 1 },
          canSearchWeb: { type: 'boolean' },
          project: { type: 'string', minLength: 1, maxLength: MAX_PROJECT_NAME_LENGTH },
        },
        required: ['name', 'job', 'instructions', 'modelId', 'canSearchWeb'],
        additionalProperties: false,
      },
    },
    limits: {
      type: 'object',
      properties: { perGoalUsd: { type: 'number' }, perDayUsd: { type: 'number' } },
      required: ['perGoalUsd', 'perDayUsd'],
      additionalProperties: false,
    },
    mainColour: { type: 'string', enum: MAIN_COLOURS.map(({ id }) => id) },
    showsOffice: { type: 'boolean' },
  },
  required: ['roleModels', 'ownAgents', 'limits', 'mainColour', 'showsOffice'],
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
    const problem = findSettingsProblem(settings);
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
    if (isOwnAgent(roleId)) return defaultModelId;
    return this.#settings.roleModels[roleId] ?? defaultModelId;
  }
}

function readSettingsFile(filePath: string): SettingsFile {
  if (!existsSync(filePath)) return { settings: DEFAULT_SETTINGS, problem: null };
  try {
    const settings: Settings = {
      ownAgents: DEFAULT_SETTINGS.ownAgents,
      mainColour: DEFAULT_SETTINGS.mainColour,
      showsOffice: DEFAULT_SETTINGS.showsOffice,
      ...JSON.parse(readFileSync(filePath, 'utf8')),
    };
    const problem =
      findSchemaProblem(settings, settingsSchema, 'settings') ?? findSettingsProblem(settings);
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

function findSettingsProblem({ limits, ownAgents }: Settings): string | null {
  const nameProblems = ownAgents.map((agent) => findAgentNameProblem(agent, ownAgents));
  return findLimitsProblem(limits) ?? nameProblems.find((problem) => problem !== null) ?? null;
}

function findLimitsProblem({ perGoalUsd, perDayUsd }: SpendingLimits): string | null {
  return perGoalUsd > 0 && perDayUsd > 0 ? null : 'Both spending limits must be more than 0';
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
