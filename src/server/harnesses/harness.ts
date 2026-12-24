import type { ModelReply, ModelRequest, WebSearchReply, WebSearchRequest } from '../model.ts';
import type { ProgramRequest, ProgramResult } from './shared/runProgram.ts';

export type ModelLimits = { contextTokens: number; maxOutputTokens: number };

export type HarnessFacts = {
  label: string;
  command: string;
  strength: string;
  howToInstall: string;
  howToSignIn: string;
  websiteUrl: string;
  sourceUrl: string;
  checkedOn: string;
  modelLimits?: ModelLimits;
};

export type SignIn = 'withPlan' | 'paidPerUse' | 'nobody' | 'unknown';

export type OfferedModel = { name: string; description: string; isRecommended: boolean };

export type ModelList = {
  request: ProgramRequest;
  readModels(result: ProgramResult): OfferedModel[];
  nameModel(name: string): string;
};

export type HarnessConnection = {
  signInCheck: string[];
  readSignIn(result: ProgramResult): SignIn;
  describeTurn(request: ModelRequest): ProgramRequest;
  readReply(result: ProgramResult, facts: HarnessFacts): ModelReply;
  modelList?: ModelList;
  webSearch?: {
    describeSearch(request: WebSearchRequest): ProgramRequest;
    readReply(result: ProgramResult, facts: HarnessFacts): WebSearchReply;
  };
};

export type Harness = { id: string } & HarnessFacts & HarnessConnection;
