import type { AgentCounts } from './agents.ts';
import type { RoleId } from './events.ts';
import type { SpendingLimits } from './settings.ts';

export type TeamInfo = {
  members: { id: RoleId; title: string; modelLabel: string | null }[];
  mostAtOnce: AgentCounts;
  usesFakeModel: boolean;
  limits: SpendingLimits;
  showsOffice: boolean;
};
