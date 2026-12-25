export type GraphicsCard = { name: string; memoryMb: number; freeMemoryMb: number };

export type ComputerInfo = {
  systemName: string;
  processor: string;
  memoryGb: number;
  graphicsCards: GraphicsCard[];
  cardProblem: string | null;
};

export type EngineState =
  | 'running'
  | 'ready'
  | 'starting'
  | 'asksForKey'
  | 'notRunning'
  | 'cannotRunHere';

export type EngineAction = 'install' | 'pause' | 'stop' | 'remove';

export type ModelAction = 'install' | 'pause' | 'remove';

export type LocalModelState = 'loaded' | 'ready' | 'missing';

export type InstallationState =
  | 'notInstalled'
  | 'installing'
  | 'paused'
  | 'handedOver'
  | 'installed'
  | 'started';

export type EngineDownload = {
  what: string;
  from: string;
  name: string;
  sizeBytes: number;
  licence: string;
  licenceUrl: string;
};

export type EngineInstallation = {
  state: InstallationState;
  step: string;
  canPause: boolean;
  problem: string;
  downloads: EngineDownload[];
  alsoGets: string;
  doneBytes: number;
  totalBytes: number;
  usesInstaller: boolean;
  folder: string;
};

export type OfferedModelState = 'notInstalled' | 'installing' | 'paused' | 'installed';

export type OfferedModel = {
  name: string;
  label: string;
  maker: string;
  strength: string;
  fileName: string;
  from: string;
  licence: string;
  licenceUrl: string;
  pageUrl: string;
  neededCardMb: number;
  fit: 'fits' | 'tooBig' | 'unknown';
  state: OfferedModelState;
  step: string;
  problem: string;
  canBeRemoved: boolean;
  doneBytes: number;
  totalBytes: number;
};

export type EngineInfo = {
  id: string;
  label: string;
  logoAddress: string | null;
  strength: string;
  websiteUrl: string;
  isMadeForThisComputer: boolean;
  isBuiltIn: boolean;
  state: EngineState;
  stateText: string;
  canBeChecked: boolean;
  installation: EngineInstallation | null;
  moreModels: OfferedModel[];
};
