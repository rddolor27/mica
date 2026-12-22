import type { ModelProvider } from '../model.ts';
import { createClaudeProvider } from './claude.ts';
import { createDeepSeekProvider } from './deepseek.ts';
import { createFakeProvider } from './fake.ts';
import { createGeminiProvider } from './gemini.ts';
import { createOllamaProvider } from './ollama.ts';
import { createOpenAiProvider } from './openai.ts';

export function createProviders(fakeScenario: string): Map<string, ModelProvider> {
  const providers = [
    createClaudeProvider(),
    createOpenAiProvider(),
    createGeminiProvider(),
    createDeepSeekProvider(),
    createOllamaProvider(),
    createFakeProvider(fakeScenario),
  ];
  return new Map(providers.map((provider) => [provider.id, provider]));
}
