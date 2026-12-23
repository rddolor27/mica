export type GraphicsCard = { name: string; memoryMb: number; freeMemoryMb: number };

export type ComputerInfo = {
  systemName: string;
  processor: string;
  memoryGb: number;
  graphicsCards: GraphicsCard[];
  cardProblem: string | null;
};

export type EngineState = 'running' | 'starting' | 'asksForKey' | 'notRunning' | 'cannotRunHere';

export type EngineInfo = {
  id: string;
  label: string;
  strength: string;
  websiteUrl: string;
  isMadeForThisComputer: boolean;
  state: EngineState;
  stateText: string;
  canBeChecked: boolean;
};
