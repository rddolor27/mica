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
  isBuiltIn?: boolean;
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

export type ModelFile = { url?: string; sizeBytes: number; sha256: string };

export type ModelOffer = {
  name: string;
  label: string;
  maker: string;
  strength: string;
  files: ModelFile[];
  licence: string;
  licenceUrl: string;
  pageUrl: string;
  neededCardMb: number;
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

export type ModelStore = {
  listModels(engineFolder: string): string[];
  download(
    engine: Engine,
    offer: ModelOffer,
    showDoneBytes: (doneBytes: number) => void,
    signal: AbortSignal,
  ): Promise<string | null>;
  remove(engine: Engine, modelName: string, signal: AbortSignal): Promise<string | null>;
  listLoaded(engine: Engine, signal: AbortSignal): Promise<string[]>;
  load(
    engine: Engine,
    modelName: string,
    contextTokens: number,
    signal: AbortSignal,
  ): Promise<string | null>;
  unload(engine: Engine, modelName: string, signal: AbortSignal): Promise<string | null>;
};

export type EngineConnection = {
  modelListPath: string;
  readModelList(response: LocalResponse, address: string): ModelListReading;
  createProvider(engine: Engine, detector: EngineDetector, limits: EngineLimits): ModelProvider;
  modelStore?: ModelStore;
};

export type Engine = {
  id: string;
  recipe: InstallRecipe | null;
  moreModels: ModelOffer[];
} & EngineFacts &
  EngineConnection;

export type EngineCatalogue = EngineLimits & { sleepsAfterMinutes: number; engines: Engine[] };
