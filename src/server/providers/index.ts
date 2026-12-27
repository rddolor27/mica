import type { EngineDetector } from '../engines/detection/engineDetector.ts';
import type { EngineCatalogue } from '../engines/engine.ts';
import type { Harness } from '../harnesses/harness.ts';
import type { HarnessDetector } from '../harnesses/harnessDetector.ts';
import type { PlanLimitBook } from '../harnesses/planLimitBook.ts';
import { createHarnessProvider } from '../harnesses/shared/harnessProvider.ts';
import type { ModelProvider } from '../model.ts';
import { createClaudeProvider } from './claude/claude.ts';
import { createDeepSeekProvider } from './deepseek/deepseek.ts';
import { createFakeProvider } from './fake/fake.ts';
import type { PreparedWork } from './fake/preparedWork.ts';
import { createGeminiProvider } from './gemini/gemini.ts';
import { createOpenAiProvider } from './openai/openai.ts';

export function createProviders(
  fakeScenario: string,
  preparedWork: PreparedWork,
  { engines, ...limits }: EngineCatalogue,
  detector: EngineDetector,
  harnesses: Harness[],
  harnessDetector: HarnessDetector,
  planLimitBook: PlanLimitBook,
): Map<string, ModelProvider> {
  const providers = [
    createClaudeProvider(),
    createOpenAiProvider(),
    createGeminiProvider(),
    createDeepSeekProvider(),
    ...harnesses.map((harness) => createHarnessProvider(harness, harnessDetector, planLimitBook)),
    ...engines.map((engine) =>
      detector.waker.startWhenNeeded(engine, engine.createProvider(engine, detector, limits)),
    ),
    createFakeProvider(fakeScenario, preparedWork),
  ];
  return new Map(providers.map((provider) => [provider.id, provider]));
}
