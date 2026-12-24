export type PlanWindowState = {
  lengthMinutes: number | null;
  usedPercent: number | null;
  isUsedUp: boolean | null;
  startsAgainAt: string | null;
};

export type PlanWindow = PlanWindowState & { readAt: string };

export type PlanLimits = {
  harnessId: string;
  label: string;
  windows: PlanWindow[];
  comesWithAnswers: boolean;
};
