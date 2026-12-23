import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RoleId } from '../shared/events.ts';
import { findSchemaProblem, type JsonSchema } from './schema.ts';

type AgentRole = {
  id: RoleId;
  title: string;
  canDo: string;
  defaultModelId: string;
  maxOutputTokens: number;
  maxTurns: number;
  maxMinutes: number;
  maxWebSearches: number;
  maxAtOnce: number;
};

export type LoadedRole = AgentRole & { instructions: string; instructionsHash: string };

const ROLE_IDS: RoleId[] = ['orchestrator', 'business-analyst', 'writer', 'qa'];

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
      maxOutputTokens: { type: 'integer', minimum: 1 },
      maxTurns: { type: 'integer', minimum: 1 },
      maxMinutes: { type: 'integer', minimum: 1 },
      maxWebSearches: { type: 'integer', minimum: 0 },
      maxAtOnce: { type: 'integer', minimum: 1 },
    },
    required: [
      'id',
      'title',
      'canDo',
      'defaultModelId',
      'maxOutputTokens',
      'maxTurns',
      'maxMinutes',
      'maxWebSearches',
      'maxAtOnce',
    ],
    additionalProperties: false,
  },
};

export function loadTeam(folder: string): Map<RoleId, LoadedRole> {
  const team: unknown = JSON.parse(readFileSync(join(folder, 'team.json'), 'utf8'));
  const problem = findSchemaProblem(team, teamSchema, 'team.json');
  if (problem) throw new Error(problem);
  const roles = team as AgentRole[];
  const missingId = ROLE_IDS.find((roleId) => roles.every(({ id }) => id !== roleId));
  if (missingId) throw new Error(`team.json has no role "${missingId}"`);
  return new Map(roles.map((role) => [role.id, loadInstructions(folder, role)]));
}

export function describeTeamProblem(folder: string, error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot read the team in ${folder}: ${reason}. Correct that file, then start the app again.`;
}

export function loadSearchInstructions(folder: string): string {
  return readFileSync(join(folder, 'web-search.md'), 'utf8');
}

function loadInstructions(folder: string, role: AgentRole): LoadedRole {
  const instructions = readFileSync(join(folder, `${role.id}.md`), 'utf8');
  const instructionsHash = createHash('sha256').update(instructions).digest('hex').slice(0, 12);
  return { ...role, instructions, instructionsHash };
}
