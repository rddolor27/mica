import type { EngineCatalogue } from '../engines/engineCatalogue.ts';
import type { EngineDetector } from '../engines/engineDetector.ts';
import type { ModelProvider } from '../model.ts';
import { createClaudeProvider } from './claude.ts';
import { createDeepSeekProvider } from './deepseek.ts';
import { createFakeProvider } from './fake.ts';
import { createGeminiProvider } from './gemini.ts';
import { createLocalEngineProvider } from './localEngine.ts';
import { createOllamaProvider } from './ollama.ts';
import { createOpenAiProvider } from './openai.ts';

export function createProviders(
  fakeScenario: string,
  { engines, minContextTokens }: EngineCatalogue,
  detector: EngineDetector,
): Map<string, ModelProvider> {
  const providers = [
    createClaudeProvider(),
    createOpenAiProvider(),
    createGeminiProvider(),
    createDeepSeekProvider(),
    ...engines.map((engine) =>
      engine.api === 'ollama'
        ? createOllamaProvider(engine, detector)
        : createLocalEngineProvider(engine, minContextTokens, detector),
    ),
    createFakeProvider(fakeScenario),
  ];
  return new Map(providers.map((provider) => [provider.id, provider]));
}
