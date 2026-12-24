import type { ComputerInfo, EngineInfo } from './engines.ts';
import type { StandardRoleId } from './events.ts';
import type { ModelEntry } from './models.ts';
import type { OwnAgent } from './ownAgents.ts';

export type SpendingLimits = { perGoalUsd: number; perDayUsd: number };

export type Settings = {
  roleModels: Partial<Record<StandardRoleId, string>>;
  ownAgents: OwnAgent[];
  limits: SpendingLimits;
  showsOffice: boolean;
};

export type RoleModel = { id: StandardRoleId; title: string; modelId: string };

export type ProviderInfo = {
  id: string;
  label: string;
  needsKey: boolean;
  setupProblem: string | null;
  models: ModelEntry[];
};

export type SettingsInfo = {
  fileProblem: string | null;
  roles: RoleModel[];
  ownAgents: OwnAgent[];
  limits: SpendingLimits;
  showsOffice: boolean;
  providers: ProviderInfo[];
  computer: ComputerInfo;
  engines: EngineInfo[];
};

export type ConnectionCheck =
  | { works: true; modelLabel: string; durationMs: number; costUsd: number }
  | { works: false; message: string };
