import type { ModelEntry } from '../shared/models.ts';
import type { EngineDetector } from './engines/detection/engineDetector.ts';
import type { ModelProvider } from './model.ts';
import type { SettingsStore } from './settings.ts';
import type { LoadedRole } from './team.ts';

export type ChosenModel = { model: ModelEntry; provider: ModelProvider };

export class ModelChooser {
  readonly #catalogue: Map<string, ModelEntry>;
  readonly #providers: Map<string, ModelProvider>;
  readonly #engineDetector: EngineDetector;
  readonly #settings: SettingsStore;

  constructor(
    catalogue: Map<string, ModelEntry>,
    providers: Map<string, ModelProvider>,
    engineDetector: EngineDetector,
    settings: SettingsStore,
  ) {
    this.#catalogue = catalogue;
    this.#providers = providers;
    this.#engineDetector = engineDetector;
    this.#settings = settings;
    for (const model of catalogue.values()) this.findModel(model.id);
  }

  listProviders(): { provider: ModelProvider; models: ModelEntry[] }[] {
    return [...this.#providers.values()].map((provider) => ({
      provider,
      models: this.#listModels(provider.id),
    }));
  }

  #listModels(providerId: string): ModelEntry[] {
    const knownModels = [...this.#catalogue.values()].filter(
      (model) => model.providerId === providerId,
    );
    return knownModels.length > 0 ? knownModels : this.#engineDetector.listUsableModels(providerId);
  }

  hasModel(modelId: string): boolean {
    return this.#findEntry(modelId) !== null;
  }

  #findEntry(modelId: string): ModelEntry | null {
    return this.#catalogue.get(modelId) ?? this.#engineDetector.findModel(modelId);
  }

  readRoleModelId(role: LoadedRole): string {
    return this.#settings.findRoleModelId(role.id, role.defaultModelId);
  }

  findRoleModel(role: LoadedRole): ChosenModel | null {
    const modelId = this.readRoleModelId(role);
    return this.hasModel(modelId) ? this.findModel(modelId) : null;
  }

  findModel(modelId: string): ChosenModel {
    const model = this.#findEntry(modelId);
    if (!model) throw new Error(`The model list has no "${modelId}". Choose another one in Settings.`);
    const provider = this.#providers.get(model.providerId);
    if (!provider) throw new Error(`${modelId} uses an unknown provider: ${model.providerId}`);
    return { model, provider };
  }

  findCheapestModel(providerId: string): ChosenModel | null {
    const listed = this.listProviders().find(({ provider }) => provider.id === providerId);
    const [model] = listed?.models.toSorted((a, b) => addTokenPrices(a) - addTokenPrices(b)) ?? [];
    return listed && model ? { model, provider: listed.provider } : null;
  }
}

function addTokenPrices({ pricing }: ModelEntry): number {
  return pricing ? pricing.inputUsdPerMillion + pricing.outputUsdPerMillion : 0;
}
