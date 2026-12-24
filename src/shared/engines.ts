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

export type EngineAction = 'install' | 'pause' | 'start' | 'stop' | 'remove';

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

export type EngineInfo = {
  id: string;
  label: string;
  logoAddress: string | null;
  strength: string;
  websiteUrl: string;
  isMadeForThisComputer: boolean;
  startsByItself: boolean;
  state: EngineState;
  stateText: string;
  canBeChecked: boolean;
  installation: EngineInstallation | null;
};
