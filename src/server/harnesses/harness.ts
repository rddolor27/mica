import type { PlanWindowState } from '../../shared/planLimits.ts';
import type { ModelReply, ModelRequest, WebSearchReply, WebSearchRequest } from '../model.ts';
import type { ProgramResult } from '../programs.ts';
import type { ProgramRequest } from './shared/runProgram.ts';

export type ModelLimits = { contextTokens: number; maxOutputTokens: number };

export type ModelVersion = { name: string; description: string; minProgramVersion?: string };

export type HarnessFacts = {
  label: string;
  command: string;
  strength: string;
  howToInstall: string;
  howToSignIn: string;
  howToUpdate?: string;
  websiteUrl: string;
  sourceUrl: string;
  checkedOn: string;
  modelLimits?: ModelLimits;
  modelVersions?: ModelVersion[];
};

export type SignIn = 'withPlan' | 'paidPerUse' | 'nobody' | 'unknown';

export type OfferedModel = {
  name: string;
  description: string;
  isRecommended: boolean;
  needsUpdate: boolean;
};

export type ModelList = {
  request: ProgramRequest;
  readModels(result: ProgramResult, facts: HarnessFacts): OfferedModel[];
  nameModel(name: string): string;
};

export type PlanLimitSource = {
  request?: ProgramRequest;
  readWindows(result: ProgramResult): PlanWindowState[];
};

export type HarnessConnection = {
  signInCheck: string[];
  readSignIn(result: ProgramResult): SignIn;
  describeTurn(request: ModelRequest): ProgramRequest;
  readReply(result: ProgramResult, facts: HarnessFacts): ModelReply;
  readAnswerPiece?(line: string): string;
  modelList?: ModelList;
  planLimits?: PlanLimitSource;
  webSearch?: {
    describeSearch(request: WebSearchRequest): ProgramRequest;
    readReply(result: ProgramResult, facts: HarnessFacts): WebSearchReply;
  };
};

export type Harness = { id: string } & HarnessFacts & HarnessConnection;
