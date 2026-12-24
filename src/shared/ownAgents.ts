import { createOwnAgentId, STANDARD_TITLES } from './agents.ts';
import type { OwnAgentId } from './events.ts';

export type OwnAgent = {
  name: string;
  job: string;
  instructions: string;
  modelId: string;
  canSearchWeb: boolean;
  project?: string;
};

export const MAX_OWN_AGENTS = 30;
export const MAX_AGENT_NAME_LENGTH = 40;
export const MAX_JOB_LENGTH = 400;
export const MAX_AGENT_INSTRUCTIONS_LENGTH = 6000;

const USABLE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} &'.-]*$/u;
const NAME_OF_A_COPY = /-\d+$/;

export function findOwnAgentId({ name }: OwnAgent): OwnAgentId {
  return createOwnAgentId(name);
}

export function worksInProject({ project }: OwnAgent, projectName: string): boolean {
  return project === undefined || project === projectName;
}

export function findAgentNameProblem(agent: OwnAgent, allAgents: OwnAgent[]): string | null {
  const { name } = agent;
  if (name === '') return 'Give the agent a name.';
  if (!USABLE_NAME.test(name)) {
    return "Start with a letter or a number, and use only letters, numbers, spaces and & ' . -";
  }
  if (NAME_OF_A_COPY.test(name)) return 'The name can\u2019t end with a hyphen and a number.';
  if (STANDARD_TITLES.some((title) => isSameName(title, name))) {
    return `Your team already has a standard agent with the name ${name}.`;
  }
  const namesake = allAgents.find(
    (other) => other !== agent && isSameName(other.name, name) && canMeet(other, agent),
  );
  return namesake ? `Another agent has the name ${namesake.name} too.` : null;
}

function canMeet(first: OwnAgent, second: OwnAgent): boolean {
  return (
    first.project === undefined ||
    second.project === undefined ||
    first.project === second.project
  );
}

function isSameName(first: string, second: string): boolean {
  return first.toLowerCase() === second.toLowerCase();
}
