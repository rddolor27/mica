import type { ModelEntry } from '../shared/models.ts';
import type { ModelProvider } from './model.ts';
import type { SettingsStore } from './settings.ts';
import type { LoadedRole } from './team.ts';

export type ChosenModel = { model: ModelEntry; provider: ModelProvider };

export type ModelFinder = {
  listUsableModels(providerId: string): ModelEntry[];
  findModel(modelId: string): ModelEntry | null;
};

export function doesOneJobAtATime({ model, provider }: ChosenModel): boolean {
  return model.runsLocally && !provider.isFake;
}

export class ModelChooser {
  readonly #catalogue: Map<string, ModelEntry>;
  readonly #providers: Map<string, ModelProvider>;
  readonly #modelFinders: ModelFinder[];
  readonly #settings: SettingsStore;

  constructor(
    catalogue: Map<string, ModelEntry>,
    providers: Map<string, ModelProvider>,
    modelFinders: ModelFinder[],
    settings: SettingsStore,
  ) {
    this.#catalogue = catalogue;
    this.#providers = providers;
    this.#modelFinders = modelFinders;
    this.#settings = settings;
    for (const model of catalogue.values()) this.findModel(model.id);
  }

  listProviders(): { provider: ModelProvider; models: ModelEntry[] }[] {
    return [...this.#providers.values()].map((provider) => ({
      provider,
      models: this.#listModels(provider.id),
    }));
  }

  listModelLabels(): Record<string, string> {
    const models = this.listProviders().flatMap((provided) => provided.models);
    return Object.fromEntries(models.map(({ id, label }) => [id, label]));
  }

  #listModels(providerId: string): ModelEntry[] {
    const foundModels = this.#modelFinders
      .flatMap((finder) => finder.listUsableModels(providerId))
      .map((model) => this.#preferKnownModel(model));
    const knownModels = [...this.#catalogue.values()].filter(
      (model) => model.providerId === providerId,
    );
    const isPlanProvider = knownModels.some(({ usesPlan }) => usesPlan);
    return [
      ...new Set(
        isPlanProvider ? [...knownModels, ...foundModels] : [...foundModels, ...knownModels],
      ),
    ];
  }

  #preferKnownModel(found: ModelEntry): ModelEntry {
    const knownModel = [...this.#catalogue.values()].find(
      ({ providerId, providerModelId }) =>
        providerId === found.providerId && providerModelId === found.providerModelId,
    );
    return knownModel ?? found;
  }

  hasModel(modelId: string): boolean {
    return this.#findEntry(modelId) !== null;
  }

  #findEntry(modelId: string): ModelEntry | null {
    const [foundModel] = this.#modelFinders.flatMap((finder) => finder.findModel(modelId) ?? []);
    return foundModel
      ? this.#preferKnownModel(foundModel)
      : (this.#catalogue.get(modelId) ?? null);
  }

  readRoleModelId(role: LoadedRole): string {
    const modelId = this.#settings.findRoleModelId(role.id, role.defaultModelId);
    return this.#findEntry(modelId)?.id ?? modelId;
  }

  findRoleModel(role: LoadedRole): ChosenModel | null {
    return this.findModelIfListed(this.readRoleModelId(role));
  }

  findModelIfListed(modelId: string): ChosenModel | null {
    return this.hasModel(modelId) ? this.findModel(modelId) : null;
  }

  countMostAtOnce(role: LoadedRole): number {
    const chosen = this.findRoleModel(role);
    return chosen && doesOneJobAtATime(chosen) ? 1 : role.maxAtOnce;
  }

  findModel(modelId: string): ChosenModel {
    const model = this.#findEntry(modelId);
    if (!model) throw new Error(`The model list has no "${modelId}". Choose another one in Settings.`);
    const provider = this.#providers.get(model.providerId);
    if (!provider) throw new Error(`${modelId} uses an unknown provider: ${model.providerId}`);
    return { model, provider };
  }

  findFakeModel(): ChosenModel {
    const fakeModel = [...this.#catalogue.keys()]
      .map((modelId) => this.findModel(modelId))
      .find(({ provider }) => provider.isFake);
    if (!fakeModel) throw new Error('The model list has no fake model.');
    return fakeModel;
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
