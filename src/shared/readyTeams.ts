import type { OwnAgent } from './ownAgents.ts';

export type ReadyAgent = Pick<OwnAgent, 'name' | 'job' | 'instructions' | 'canSearchWeb'>;

export type ReadyTeam = {
  name: string;
  purpose: string;
  lead: ReadyAgent;
  members: ReadyAgent[];
};

export type TeamAgents = { lead: OwnAgent; members: OwnAgent[] };

export function createTeamAgents(
  { name, lead, members }: ReadyTeam,
  modelId: string,
  project?: string,
): TeamAgents {
  const createAgent = (agent: ReadyAgent, isLead: boolean): OwnAgent => ({
    ...agent,
    modelId,
    project,
    team: { name, isLead },
  });
  return {
    lead: createAgent(lead, true),
    members: members.map((member) => createAgent(member, false)),
  };
}
