import type { ComputerInfo, EngineInfo } from './engines.ts';
import type { RoleId } from './events.ts';
import type { ModelEntry } from './models.ts';

export type SpendingLimits = { perGoalUsd: number; perDayUsd: number };

export type Settings = {
  roleModels: Partial<Record<RoleId, string>>;
  limits: SpendingLimits;
};

export type RoleModel = { id: RoleId; title: string; modelId: string };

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
  limits: SpendingLimits;
  providers: ProviderInfo[];
  computer: ComputerInfo;
  engines: EngineInfo[];
};

export type ConnectionCheck =
  | { works: true; modelLabel: string; durationMs: number; costUsd: number }
  | { works: false; message: string };
