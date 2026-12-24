import type { ModelProvider } from '../model.ts';
import type { JsonRecord } from '../providers/shared/answerParts.ts';
import type { EngineDetector } from './detection/engineDetector.ts';
import type { LocalResponse } from './shared/localHttp.ts';

export type HardwareNeed = {
  platform: string;
  arch: string;
  minSystemVersion?: string;
  minAppleChip?: number;
  nvidia?: { minComputeCapability: string; minDriverVersion: string };
};

export type EngineFacts = {
  label: string;
  address: string;
  otherAddresses?: string[];
  runsOn: HardwareNeed[];
  strength: string;
  needs: string;
  howToStart: string;
  howToTurnOffKey?: string;
  sleepsAfterMinutes?: number;
  websiteUrl: string;
  sourceUrl: string;
  checkedOn: string;
};

export type RecipeFile = {
  id: string;
  what: string;
  url: string;
  sizeBytes: number;
  sha256: string;
  licence: string;
  licenceUrl: string;
  unpack?: { topFolders: number };
  place?: string;
  model?: { name: string; minCardMb: number; minFreeCardMb: number };
};

export type RecipeCommand = {
  program: string;
  arguments: string[];
  variables?: { name: string; value: string }[];
  pathFolders?: string[];
};

export type InstallRecipe = {
  platform: string;
  arch: string;
  files: RecipeFile[];
  notes?: { place: string; text: string }[];
  prepare?: RecipeCommand & { what: string };
  start?: RecipeCommand;
  silentInstall?: { arguments: string[] };
  sourceUrl: string;
  checkedOn: string;
};

export type EngineLimits = { minContextTokens: number; maxOutputTokens: number };

export type ServedModel = {
  name: string;
  loadedName?: string;
  contextTokens: number | null;
  requestFields?: JsonRecord;
  loadProblem?: string;
  unusableReason?: string;
};

export type ModelListReading = ServedModel[] | 'starting' | 'asksForKey' | null;

export type EngineConnection = {
  modelListPath: string;
  readModelList(response: LocalResponse, address: string): ModelListReading;
  createProvider(engine: Engine, detector: EngineDetector, limits: EngineLimits): ModelProvider;
};

export type Engine = { id: string; recipe: InstallRecipe | null } & EngineFacts & EngineConnection;

export type EngineCatalogue = EngineLimits & { engines: Engine[] };
