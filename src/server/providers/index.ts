import type { EngineDetector } from '../engines/detection/engineDetector.ts';
import type { EngineCatalogue } from '../engines/engine.ts';
import type { ModelProvider } from '../model.ts';
import { createClaudeProvider } from './claude.ts';
import { createDeepSeekProvider } from './deepseek.ts';
import { createFakeProvider } from './fake.ts';
import { createGeminiProvider } from './gemini.ts';
import { createOpenAiProvider } from './openai.ts';

export function createProviders(
  fakeScenario: string,
  { engines, ...limits }: EngineCatalogue,
  detector: EngineDetector,
): Map<string, ModelProvider> {
  const providers = [
    createClaudeProvider(),
    createOpenAiProvider(),
    createGeminiProvider(),
    createDeepSeekProvider(),
    ...engines.map((engine) => engine.createProvider(engine, detector, limits)),
    createFakeProvider(fakeScenario),
  ];
  return new Map(providers.map((provider) => [provider.id, provider]));
}
