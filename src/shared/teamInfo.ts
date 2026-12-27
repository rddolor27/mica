import {
  type AgentCounts,
  type AgentId,
  findRoleId,
  ONE_OF_EACH,
  type Superior,
} from './agents.ts';
import type { RoleId } from './events.ts';
import { type GoalView, listAgentsOnGoal } from './goalView.ts';
import type { MainColourId } from './mainColours.ts';
import type { SpendingLimits } from './settings.ts';

export type TeamMember = {
  id: RoleId;
  modelLabel: string | null;
  mostAtOnce: number;
  reportsTo: Superior;
  teamName?: string;
  project?: string;
};

export type TeamInfo = {
  members: TeamMember[];
  usesFakeModel: boolean;
  fakeModelLabel: string;
  limits: SpendingLimits;
  mainColour: MainColourId;
  showsOffice: boolean;
  modelLabels: Record<string, string>;
};

export function listMembers({ members }: TeamInfo, projectName: string): TeamMember[] {
  return members.filter(({ project }) => project === undefined || project === projectName);
}

export function listSampleMembers(teamInfo: TeamInfo, projectName: string): TeamMember[] {
  return listMembers(teamInfo, projectName).map((member) => ({
    ...member,
    modelLabel: teamInfo.fakeModelLabel,
  }));
}

export function listMembersOn(
  goal: GoalView | undefined,
  teamInfo: TeamInfo,
  projectName: string,
): TeamMember[] {
  return goal?.isSample
    ? listSampleMembers(teamInfo, projectName)
    : listMembers(teamInfo, projectName);
}

export function findMember(members: TeamMember[], agentId: AgentId): TeamMember | undefined {
  const roleId = findRoleId(agentId);
  return members.find(({ id }) => id === roleId);
}

export function countMostAtOnce(members: TeamMember[]): AgentCounts {
  const counts = members.map(({ id, mostAtOnce }) => [id, mostAtOnce]);
  return { ...ONE_OF_EACH, ...Object.fromEntries(counts) };
}

export function listAgentsOnFloor(goal: GoalView | undefined, members: TeamMember[]): AgentId[] {
  return goal ? listAgentsOnGoal(goal) : members.map(({ id }) => id);
}
