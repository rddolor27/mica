import type { RoleId } from '../shared/events.ts';
import type { Settings, SettingsInfo } from '../shared/settings.ts';
import type { ModelChooser } from './modelChooser.ts';
import type { CommandResult } from './requirementsFlow.ts';
import type { SettingsStore } from './settings.ts';
import type { LoadedRole } from './team.ts';

export class SettingsEditor {
  readonly #settings: SettingsStore;
  readonly #modelChooser: ModelChooser;
  readonly #team: Map<RoleId, LoadedRole>;

  constructor(settings: SettingsStore, modelChooser: ModelChooser, team: Map<RoleId, LoadedRole>) {
    this.#settings = settings;
    this.#modelChooser = modelChooser;
    this.#team = team;
  }

  readInfo(): SettingsInfo {
    return {
      fileProblem: this.#settings.findFileProblem(),
      roles: [...this.#team.values()].map((role) => ({
        id: role.id,
        title: role.title,
        modelId: this.#modelChooser.readRoleModelId(role),
      })),
      limits: this.#settings.read().limits,
      providers: this.#modelChooser.listProviders().map(({ provider, models }) => ({
        id: provider.id,
        label: provider.label,
        needsKey: models.some((model) => !model.runsLocally),
        setupProblem: provider.findSetupProblem(),
        models,
      })),
    };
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
