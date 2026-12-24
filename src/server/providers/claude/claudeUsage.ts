import type { Usage } from '../../../shared/events.ts';
import { isRecord, isTokenCount } from '../shared/answerParts.ts';

export function readClaudeUsage(usage: unknown): Usage | null {
  if (!isRecord(usage)) return null;
  const inputTokens = usage.input_tokens;
  const cachedInputTokens = usage.cache_read_input_tokens ?? 0;
  const cacheWriteTokens = usage.cache_creation_input_tokens ?? 0;
  const outputTokens = usage.output_tokens;
  return isTokenCount(inputTokens) &&
    isTokenCount(cachedInputTokens) &&
    isTokenCount(cacheWriteTokens) &&
    isTokenCount(outputTokens)
    ? { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens }
    : null;
}
