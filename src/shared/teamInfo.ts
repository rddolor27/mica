import type { RoleId } from './events.ts';
import type { SpendingLimits } from './settings.ts';

export type TeamInfo = {
  members: { id: RoleId; title: string; modelLabel: string | null; needsModel: boolean }[];
  usesFakeModel: boolean;
  limits: SpendingLimits;
};
