import type { AssistantMessage, EndState, Usage } from '../shared/events.ts';
import type { ObjectSchema } from './schema.ts';

export type ToolResult = { callId: string; succeeded: boolean; text: string };

export type Message =
  | { role: 'user'; text: string }
  | AssistantMessage
  | { role: 'toolResults'; results: ToolResult[] };

export type ToolDescription = { name: string; description: string; inputSchema: ObjectSchema };

export type ModelRequest = {
  modelId: string;
  instructions: string;
  messages: Message[];
  tools: ToolDescription[];
  maxOutputTokens: number;
  signal: AbortSignal;
};

export type ModelReply =
  | { ok: true; message: AssistantMessage; endState: EndState; usage: Usage; costUsd: number }
  | { ok: false; message: string };

export type ModelProvider = {
  label: string;
  isFake: boolean;
  requestReply(request: ModelRequest): Promise<ModelReply>;
};
