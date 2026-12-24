import type { ModelReply, ModelRequest, WebSearchReply, WebSearchRequest } from '../model.ts';
import type { ProgramRequest, ProgramResult } from './shared/runProgram.ts';

export type HarnessFacts = {
  label: string;
  command: string;
  strength: string;
  howToInstall: string;
  howToSignIn: string;
  websiteUrl: string;
  sourceUrl: string;
  checkedOn: string;
};

export type SignIn = 'withPlan' | 'paidPerUse' | 'nobody' | 'unknown';

export type HarnessConnection = {
  signInCheck: string[];
  readSignIn(result: ProgramResult): SignIn;
  describeTurn(request: ModelRequest): ProgramRequest;
  readReply(result: ProgramResult, facts: HarnessFacts): ModelReply;
  webSearch?: {
    describeSearch(request: WebSearchRequest): ProgramRequest;
    readReply(result: ProgramResult, facts: HarnessFacts): WebSearchReply;
  };
};

export type Harness = { id: string } & HarnessFacts & HarnessConnection;
