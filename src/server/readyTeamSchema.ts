import {
  MAX_AGENT_INSTRUCTIONS_LENGTH,
  MAX_AGENT_NAME_LENGTH,
  MAX_JOB_LENGTH,
  MAX_TEAM_NAME_LENGTH,
} from '../shared/ownAgents.ts';
import type { ReadyAgent } from '../shared/readyTeams.ts';
import type { JsonSchema, ObjectSchema } from './schema.ts';

export const teamNameSchema: JsonSchema = {
  type: 'string',
  minLength: 1,
  maxLength: MAX_TEAM_NAME_LENGTH,
};

export const readyAgentProperties: Record<keyof ReadyAgent, JsonSchema> = {
  name: { type: 'string', minLength: 1, maxLength: MAX_AGENT_NAME_LENGTH },
  job: { type: 'string', minLength: 1, maxLength: MAX_JOB_LENGTH },
  instructions: { type: 'string', maxLength: MAX_AGENT_INSTRUCTIONS_LENGTH },
  canSearchWeb: { type: 'boolean' },
};

const readyAgentSchema: ObjectSchema = {
  type: 'object',
  properties: readyAgentProperties,
  required: Object.keys(readyAgentProperties),
  additionalProperties: false,
};

export const readyTeamSchema: ObjectSchema = {
  type: 'object',
  properties: {
    name: teamNameSchema,
    purpose: { type: 'string', minLength: 1 },
    lead: readyAgentSchema,
    members: { type: 'array', minItems: 1, items: readyAgentSchema },
  },
  required: ['name', 'purpose', 'lead', 'members'],
  additionalProperties: false,
};
