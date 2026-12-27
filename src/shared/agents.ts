import type { AuthorId, OwnAgentId, RoleId, StandardRoleId } from './events.ts';

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

export type AgentId = RoleId | `${RoleId}-${number}`;

export type AgentCounts = Record<RoleId, number>;

export type Superior = RoleId | 'owner';

export const ONE_OF_EACH: AgentCounts = {
  orchestrator: 1,
  'business-analyst': 1,
  writer: 1,
  qa: 1,
};

const OWN_AGENT_MARK = 'own:';

const ROLE_TITLES: Record<StandardRoleId, string> = {
  orchestrator: 'Orchestrator',
  'business-analyst': 'Business analyst',
  writer: 'Writer',
  qa: 'QA',
};

const NAMES_IN_SENTENCE: Record<StandardRoleId, string> = {
  orchestrator: 'the orchestrator',
  'business-analyst': 'the business analyst',
  writer: 'the writer',
  qa: 'QA',
};

export const STANDARD_TITLES = Object.values(ROLE_TITLES);

export function isOwnAgent(id: string): id is OwnAgentId {
  return id.startsWith(OWN_AGENT_MARK);
}

export function createOwnAgentId(name: string): OwnAgentId {
  return `${OWN_AGENT_MARK}${name}`;
}

export function isAuthorId(id: RoleId): id is AuthorId {
  return id === 'writer' || isOwnAgent(id);
}

export function listAuthors(counts: AgentCounts): AgentId[] {
  const authors = (Object.keys(counts) as RoleId[]).filter(isAuthorId);
  return authors.flatMap((author) => listAgentIds(author, counts[author] ?? 0));
}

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
  const title = nameRole(findRoleId(agentId));
  return number === 1 ? title : `${title} ${number}`;
}

export function nameRole(roleId: RoleId): string {
  return isOwnAgent(roleId) ? roleId.slice(OWN_AGENT_MARK.length) : ROLE_TITLES[roleId];
}

export function nameSuperior(superior: Superior): string {
  return superior === 'owner' ? 'You' : nameRole(superior);
}

export function describeAgentCounts(counts: AgentCounts): string {
  const { writer, qa } = counts;
  const ownAgents = listAuthors(counts).filter(isOwnAgent).map(nameAgent);
  const joining = [
    ...(writer > 0 ? [writer === 1 ? '1 writer' : `${writer} writers`] : []),
    ...ownAgents,
    ...(qa > 0 ? [qa === 1 ? '1 QA agent' : `${qa} QA agents`] : []),
  ];
  return joining.length > 0 ? listFormat.format(joining) : 'No agent';
}

export function nameAgentInSentence(agentId: AgentId): string {
  const number = findAgentNumber(agentId);
  const roleId = findRoleId(agentId);
  if (isOwnAgent(roleId)) return nameAgent(agentId);
  const name = NAMES_IN_SENTENCE[roleId];
  return number === 1 ? name : `${name.replace(/^the /, '')} ${number}`;
}
