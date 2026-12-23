import type { RoleId } from './events.ts';

export type AgentId = RoleId | `${RoleId}-${number}`;

export type AgentCounts = Record<RoleId, number>;

export const ONE_OF_EACH: AgentCounts = {
  orchestrator: 1,
  'business-analyst': 1,
  writer: 1,
  qa: 1,
};

const ROLE_TITLES: Record<RoleId, string> = {
  orchestrator: 'Orchestrator',
  'business-analyst': 'Business analyst',
  writer: 'Writer',
  qa: 'QA',
};

const NAMES_IN_SENTENCE: Record<RoleId, string> = {
  orchestrator: 'the orchestrator',
  'business-analyst': 'the business analyst',
  writer: 'the writer',
  qa: 'QA',
};

export function listAgentIds(roleId: RoleId, count: number): AgentId[] {
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? roleId : (`${roleId}-${index + 1}` as const),
  );
}

export function findRoleId(agentId: AgentId): RoleId {
  return agentId.replace(/-\d+$/, '') as RoleId;
}

export function findAgentNumber(agentId: AgentId): number {
  return Number(/-(\d+)$/.exec(agentId)?.[1] ?? 1);
}

export function nameAgent(agentId: AgentId): string {
  const number = findAgentNumber(agentId);
  const title = ROLE_TITLES[findRoleId(agentId)];
  return number === 1 ? title : `${title} ${number}`;
}

export function describeAgentCounts({ writer, qa }: AgentCounts): string {
  const writers = writer === 1 ? '1 writer' : `${writer} writers`;
  const checkers = qa === 1 ? '1 QA agent' : `${qa} QA agents`;
  return `${writers} and ${checkers}`;
}

export function nameAgentInSentence(agentId: AgentId): string {
  const number = findAgentNumber(agentId);
  const name = NAMES_IN_SENTENCE[findRoleId(agentId)];
  return number === 1 ? name : `${name.replace(/^the /, '')} ${number}`;
}
