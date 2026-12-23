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

const teamSchema: JsonSchema = {
  type: 'array',
  minItems: 1,
  items: {
    type: 'object',
    properties: {
      id: { type: 'string', enum: ['orchestrator', 'business-analyst', 'writer', 'qa'] },
      title: { type: 'string', minLength: 1 },
      canDo: { type: 'string', minLength: 1 },
      defaultModelId: { type: 'string', minLength: 1 },
      maxOutputTokens: { type: 'integer' },
      maxTurns: { type: 'integer' },
      maxMinutes: { type: 'integer' },
      maxWebSearches: { type: 'integer' },
      maxAtOnce: { type: 'integer' },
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
  return new Map((team as AgentRole[]).map((role) => [role.id, loadInstructions(folder, role)]));
}

export function loadSearchInstructions(folder: string): string {
  return readFileSync(join(folder, 'web-search.md'), 'utf8');
}

function loadInstructions(folder: string, role: AgentRole): LoadedRole {
  const instructions = readFileSync(join(folder, `${role.id}.md`), 'utf8');
  const instructionsHash = createHash('sha256').update(instructions).digest('hex').slice(0, 12);
  return { ...role, instructions, instructionsHash };
}
