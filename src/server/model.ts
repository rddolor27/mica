import type { AssistantMessage, EndState, Usage, WebSource } from '../shared/events.ts';
import type { ModelEntry } from '../shared/models.ts';
import type { ObjectSchema } from './schema.ts';

export type ToolResult = { callId: string; succeeded: boolean; text: string };

export type Message =
  | { role: 'user'; text: string }
  | AssistantMessage
  | { role: 'toolResults'; results: ToolResult[] };

export type ToolDescription = { name: string; description: string; inputSchema: ObjectSchema };

export type ModelRequest = {
  model: ModelEntry;
  instructions: string;
  messages: Message[];
  tools: ToolDescription[];
  maxOutputTokens: number;
  signal: AbortSignal;
  showEngineStart?(engineLabel: string, isStarting: boolean): void;
  showAnswerSoFar?(text: string): void;
};

export type ModelErrorKind =
  | 'notSetUp'
  | 'wrongKey'
  | 'noBalance'
  | 'rateLimited'
  | 'tooLong'
  | 'badRequest'
  | 'serverError'
  | 'noConnection';

export type ModelFailure = { ok: false; kind: ModelErrorKind; message: string };

export type ModelReply =
  | { ok: true; message: AssistantMessage; endState: EndState; usage: Usage }
  | ModelFailure;

export type WebSearchRequest = {
  model: ModelEntry;
  instructions: string;
  question: string;
  maxSearches: number;
  maxOutputTokens: number;
  signal: AbortSignal;
};

export type WebSearchReply =
  | {
      ok: true;
      text: string;
      sources: WebSource[];
      problem: string | null;
      searchCount: number;
      usage: Usage;
    }
  | ModelFailure;

export type ModelProvider = {
  id: string;
  label: string;
  isFake: boolean;
  keyName?: string;
  findSetupProblem(): string | null;
  requestReply(request: ModelRequest): Promise<ModelReply>;
  searchWeb?(request: WebSearchRequest): Promise<WebSearchReply>;
};
