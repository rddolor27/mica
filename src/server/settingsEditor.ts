import type { RoleId } from '../shared/events.ts';
import type { ModelEntry } from '../shared/models.ts';
import type { Settings, SettingsInfo } from '../shared/settings.ts';
import type { EngineDetector } from './engines/detection/engineDetector.ts';
import type { ModelChooser } from './modelChooser.ts';
import type { CommandResult } from './requirementsFlow.ts';
import type { SettingsStore } from './settings.ts';
import type { LoadedRole } from './team.ts';

export class SettingsEditor {
  readonly #settings: SettingsStore;
  readonly #modelChooser: ModelChooser;
  readonly #engineDetector: EngineDetector;
  readonly #team: Map<RoleId, LoadedRole>;

  constructor(
    settings: SettingsStore,
    modelChooser: ModelChooser,
    engineDetector: EngineDetector,
    team: Map<RoleId, LoadedRole>,
  ) {
    this.#settings = settings;
    this.#modelChooser = modelChooser;
    this.#engineDetector = engineDetector;
    this.#team = team;
  }

  async readInfo(): Promise<SettingsInfo> {
    const { computer, engines } = await this.#engineDetector.detect();
    return {
      fileProblem: this.#settings.findFileProblem(),
      roles: [...this.#team.values()].map((role) => ({
        id: role.id,
        title: role.title,
        modelId: this.#modelChooser.readRoleModelId(role),
      })),
      limits: this.#settings.read().limits,
      showsOffice: this.#settings.read().showsOffice,
      providers: this.#modelChooser
        .listProviders()
        .map(({ provider, models }) => {
          const setupProblem = provider.findSetupProblem();
          return {
            id: provider.id,
            label: provider.label,
            needsKey: models.some((model) => !model.runsLocally),
            setupProblem,
            models: setupProblem === null ? models : this.#addChosenModels(models, provider.id),
          };
        })
        .filter(({ models }) => models.length > 0),
      computer,
      engines,
    };
  }

  #addChosenModels(models: ModelEntry[], providerId: string): ModelEntry[] {
    const chosenModels = [...this.#team.values()].flatMap(
      (role) => this.#modelChooser.findRoleModel(role)?.model ?? [],
    );
    const ofProvider = chosenModels.filter((model) => model.providerId === providerId);
    return [...new Map([...models, ...ofProvider].map((model) => [model.id, model])).values()];
  }

  save(settings: Settings): CommandResult {
    const unknownModelId = Object.values(settings.roleModels).find(
      (modelId) => !this.#modelChooser.hasModel(modelId),
    );
    return unknownModelId === undefined
      ? this.#settings.save(settings)
      : { ok: false, message: `The model list has no "${unknownModelId}".` };
  }
}
