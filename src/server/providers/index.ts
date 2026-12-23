import type { EngineDetector } from '../engines/detection/engineDetector.ts';
import type { EngineCatalogue } from '../engines/engine.ts';
import type { ModelProvider } from '../model.ts';
import { createClaudeProvider } from './claude/claude.ts';
import { createDeepSeekProvider } from './deepseek/deepseek.ts';
import { createFakeProvider } from './fake/fake.ts';
import { createGeminiProvider } from './gemini/gemini.ts';
import { createOpenAiProvider } from './openai/openai.ts';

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
