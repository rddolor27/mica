import type { ModelEntry } from '../shared/models.ts';
import type { ModelProvider } from './model.ts';
import type { SettingsStore } from './settings.ts';
import type { LoadedRole } from './team.ts';

export type ChosenModel = { model: ModelEntry; provider: ModelProvider };

export class ModelChooser {
  readonly #catalogue: Map<string, ModelEntry>;
  readonly #providers: Map<string, ModelProvider>;
  readonly #settings: SettingsStore;

  constructor(
    catalogue: Map<string, ModelEntry>,
    providers: Map<string, ModelProvider>,
    settings: SettingsStore,
  ) {
    this.#catalogue = catalogue;
    this.#providers = providers;
    this.#settings = settings;
    for (const model of catalogue.values()) this.findModel(model.id);
  }

  listProviders(): { provider: ModelProvider; models: ModelEntry[] }[] {
    const models = [...this.#catalogue.values()];
    return [...this.#providers.values()]
      .map((provider) => ({
        provider,
        models: models.filter(({ providerId }) => providerId === provider.id),
      }))
      .filter((listed) => listed.models.length > 0);
  }

  hasModel(modelId: string): boolean {
    return this.#catalogue.has(modelId);
  }

  readRoleModelId(role: LoadedRole): string {
    return this.#settings.findRoleModelId(role.id, role.defaultModelId);
  }

  findRoleModel(role: LoadedRole): ChosenModel | null {
    const modelId = this.readRoleModelId(role);
    return this.hasModel(modelId) ? this.findModel(modelId) : null;
  }

  findModel(modelId: string): ChosenModel {
    const model = this.#catalogue.get(modelId);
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
