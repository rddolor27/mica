import type { AppsInfo } from './apps.ts';
import type { ComputerInfo, EngineInfo } from './engines.ts';
import type { StandardRoleId } from './events.ts';
import type { HarnessInfo } from './harnesses.ts';
import type { MainColourId } from './mainColours.ts';
import type { ModelEntry } from './models.ts';
import type { OwnAgent } from './ownAgents.ts';
import type { ReadyTeam } from './readyTeams.ts';
import type { SkillsInfo } from './skills.ts';
import type { WebKitState } from './webKit.ts';

export type SpendingLimits = { perGoalUsd: number; perDayUsd: number };

export type Settings = {
  roleModels: Partial<Record<StandardRoleId, string>>;
  ownAgents: OwnAgent[];
  limits: SpendingLimits;
  mainColour: MainColourId;
  showsOffice: boolean;
};

export type RoleModel = { id: StandardRoleId; title: string; modelId: string };

export type ProviderNeed = 'key' | 'signIn' | 'nothing';

export type ModelChoice = ModelEntry & { logoAddress: string | null };

export type ProviderInfo = {
  id: string;
  label: string;
  logoAddress: string | null;
  needs: ProviderNeed;
  setupProblem: string | null;
  models: ModelChoice[];
};

export type SettingsInfo = {
  fileProblem: string | null;
  roles: RoleModel[];
  ownAgents: OwnAgent[];
  readyTeams: ReadyTeam[];
  skills: SkillsInfo;
  apps: AppsInfo;
  limits: SpendingLimits;
  mainColour: MainColourId;
  showsOffice: boolean;
  providers: ProviderInfo[];
  computer: ComputerInfo;
  engines: EngineInfo[];
  harnesses: HarnessInfo[];
  webKit: WebKitState;
};

export type ConnectionCheck =
  | { works: true; modelLabel: string; durationMs: number; costUsd: number; usesPlan: boolean }
  | { works: false; message: string };
