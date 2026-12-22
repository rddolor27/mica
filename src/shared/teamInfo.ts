import type { RoleId } from './events.ts';

export type TeamInfo = {
  members: { id: RoleId; title: string }[];
  usesFakeModel: boolean;
};
