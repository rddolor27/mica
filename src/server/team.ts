import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AuthorId, RoleId, SoloTaskKind, StandardRoleId } from '../shared/events.ts';
import { findOwnAgentId, type OwnAgent, worksInProject } from '../shared/ownAgents.ts';
import { findSchemaProblem, type JsonSchema, type ObjectSchema } from './schema.ts';

type RoleLimits = {
  maxOutputTokens: number;
  maxTurns: number;
  maxTurnsWithApps?: number;
  maxMinutes: number;
  maxWebSearches: number;
  maxAtOnce: number;
};

type AgentRole<Id extends RoleId> = RoleLimits & {
  id: Id;
  title: string;
  canDo: string;
  defaultModelId: string;
};

export type LoadedRole<Id extends RoleId = RoleId> = AgentRole<Id> & {
  instructions: string;
  instructionsHash: string;
};

export type TeamFiles = {
  standardRoles: LoadedRole<StandardRoleId>[];
  ownAgentLimits: RoleLimits;
  ownAgentInstructions: string;
  soloRoles: Record<SoloTaskKind, LoadedRole<'orchestrator'>>;
};

const ROLE_IDS: StandardRoleId[] = ['orchestrator', 'business-analyst', 'writer', 'qa'];

const limitProperties: Record<Exclude<keyof RoleLimits, 'maxTurnsWithApps'>, JsonSchema> = {
  maxOutputTokens: { type: 'integer', minimum: 1 },
  maxTurns: { type: 'integer', minimum: 1 },
  maxMinutes: { type: 'integer', minimum: 1 },
  maxWebSearches: { type: 'integer', minimum: 0 },
  maxAtOnce: { type: 'integer', minimum: 1 },
};

const limitsSchema: ObjectSchema = {
  type: 'object',
  properties: { ...limitProperties, maxTurnsWithApps: { type: 'integer', minimum: 1 } },
  required: Object.keys(limitProperties),
  additionalProperties: false,
};

const teamSchema: JsonSchema = {
  type: 'array',
  maxItems: ROLE_IDS.length,
  items: {
    type: 'object',
    properties: {
      id: { type: 'string', enum: ROLE_IDS },
      title: { type: 'string', minLength: 1 },
      canDo: { type: 'string', minLength: 1 },
      defaultModelId: { type: 'string', minLength: 1 },
      ...limitsSchema.properties,
    },
    required: ['id', 'title', 'canDo', 'defaultModelId', ...limitsSchema.required],
    additionalProperties: false,
  },
};

export class Team {
  readonly #files: TeamFiles;
  readonly #readOwnAgents: () => OwnAgent[];

  constructor(files: TeamFiles, readOwnAgents: () => OwnAgent[]) {
    this.#files = files;
    this.#readOwnAgents = readOwnAgents;
  }

  listStandardRoles(): LoadedRole<StandardRoleId>[] {
    return this.#files.standardRoles;
  }

  listOwnRoles(): { role: LoadedRole; project: string | undefined }[] {
    return this.#readOwnAgents().map((agent) => ({
      role: this.#createOwnRole(agent),
      project: agent.project,
    }));
  }

  listRoles(project: string): LoadedRole[] {
    const ownAgents = this.#readOwnAgents().filter((agent) => worksInProject(agent, project));
    return [
      ...this.#files.standardRoles,
      ...ownAgents.map((agent) => this.#createOwnRole(agent)),
    ];
  }

  listAuthorIds(project: string): AuthorId[] {
    const ownAgents = this.#readOwnAgents().filter((agent) => worksInProject(agent, project));
    return ['writer', ...ownAgents.map(findOwnAgentId)];
  }

  readSoloRole(taskKind: SoloTaskKind): LoadedRole {
    return this.#files.soloRoles[taskKind];
  }

  findRole(roleId: RoleId, project: string): LoadedRole | null {
    return this.listRoles(project).find(({ id }) => id === roleId) ?? null;
  }

  #createOwnRole(agent: OwnAgent): LoadedRole {
    const { ownAgentLimits, ownAgentInstructions } = this.#files;
    return addInstructions(
      {
        ...ownAgentLimits,
        id: findOwnAgentId(agent),
        title: agent.name,
        canDo: describeOwnJob(agent),
        defaultModelId: agent.modelId,
        maxWebSearches: agent.canSearchWeb ? ownAgentLimits.maxWebSearches : 0,
      },
      [
        ownAgentInstructions.trimEnd(),
        `## Your role\n\nYou are the ${agent.name} of this team. ${agent.job}`,
        ...(agent.instructions === ''
          ? []
          : [`## How the owner wants you to work\n\n${agent.instructions}`]),
      ].join('\n\n'),
    );
  }
}

export function loadTeamFiles(folder: string): TeamFiles {
  const roles = readRoleFile<AgentRole<StandardRoleId>[]>(folder, 'team.json', teamSchema);
  const missingId = ROLE_IDS.find((roleId) => roles.every(({ id }) => id !== roleId));
  if (missingId) throw new Error(`team.json has no role "${missingId}"`);
  return {
    standardRoles: roles.map((role) =>
      addInstructions(role, readFileSync(join(folder, `${role.id}.md`), 'utf8')),
    ),
    ownAgentLimits: readRoleFile<RoleLimits>(folder, 'own-agent.json', limitsSchema),
    ownAgentInstructions: readFileSync(join(folder, 'own-agent.md'), 'utf8'),
    soloRoles: {
      workInFolder: loadSoloRole(folder, roles, 'folder-work'),
      workOnWeb: loadSoloRole(folder, roles, 'web-work'),
      answerInChat: loadSoloRole(folder, roles, 'chat'),
    },
  };
}

function loadSoloRole(
  folder: string,
  roles: AgentRole<StandardRoleId>[],
  fileName: string,
): LoadedRole<'orchestrator'> {
  const lead = roles.find(({ id }) => id === 'orchestrator');
  if (!lead) throw new Error('team.json has no role "orchestrator"');
  const limits = readRoleFile<RoleLimits>(folder, `${fileName}.json`, limitsSchema);
  const instructions = readFileSync(join(folder, `${fileName}.md`), 'utf8');
  return addInstructions({ ...lead, ...limits, id: 'orchestrator' }, instructions);
}

export function describeTeamProblem(folder: string, error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot read the team in ${folder}: ${reason}. Correct that file, then start the app again.`;
}

export function loadSearchInstructions(folder: string): string {
  return readFileSync(join(folder, 'web-search.md'), 'utf8');
}

function readRoleFile<T>(folder: string, fileName: string, schema: JsonSchema): T {
  const content: unknown = JSON.parse(readFileSync(join(folder, fileName), 'utf8'));
  const problem = findSchemaProblem(content, schema, fileName);
  if (problem) throw new Error(problem);
  return content as T;
}

function addInstructions<Id extends RoleId>(
  role: AgentRole<Id>,
  instructions: string,
): LoadedRole<Id> {
  const instructionsHash = createHash('sha256').update(instructions).digest('hex').slice(0, 12);
  return { ...role, instructions, instructionsHash };
}

function describeOwnJob({ job, canSearchWeb }: OwnAgent): string {
  const search = canSearchWeb
    ? 'With some models it can look up single facts on the web.'
    : "It can't look things up on the web.";
  return `${job} Delivers one document for each task. ${search}`;
}
