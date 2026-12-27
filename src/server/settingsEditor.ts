import type { ModelEntry } from '../shared/models.ts';
import type { ModelChoice, ProviderNeed, Settings, SettingsInfo } from '../shared/settings.ts';
import type { AppKeeper } from './apps/appKeeper.ts';
import type { EngineDetector } from './engines/detection/engineDetector.ts';
import type { HarnessDetector } from './harnesses/harnessDetector.ts';
import type { LogoShelf } from './logoShelf.ts';
import { type ModelChooser, refuseUnknownModel } from './modelChooser.ts';
import type { CommandResult } from './requirementsFlow.ts';
import type { SettingsStore } from './settings.ts';
import type { SkillShelf } from './skills/skillShelf.ts';
import type { Team } from './team.ts';
import type { NocaKit } from './webWork/noca/nocaKit.ts';

export class SettingsEditor {
  readonly #settings: SettingsStore;
  readonly #modelChooser: ModelChooser;
  readonly #engineDetector: EngineDetector;
  readonly #harnessDetector: HarnessDetector;
  readonly #team: Team;
  readonly #logoShelf: LogoShelf;
  readonly #webKit: NocaKit;
  readonly #skillShelf: SkillShelf;
  readonly #appKeeper: AppKeeper;

  constructor(
    settings: SettingsStore,
    modelChooser: ModelChooser,
    engineDetector: EngineDetector,
    harnessDetector: HarnessDetector,
    team: Team,
    logoShelf: LogoShelf,
    webKit: NocaKit,
    skillShelf: SkillShelf,
    appKeeper: AppKeeper,
  ) {
    this.#settings = settings;
    this.#modelChooser = modelChooser;
    this.#engineDetector = engineDetector;
    this.#harnessDetector = harnessDetector;
    this.#team = team;
    this.#logoShelf = logoShelf;
    this.#webKit = webKit;
    this.#skillShelf = skillShelf;
    this.#appKeeper = appKeeper;
  }

  async readInfo(): Promise<SettingsInfo> {
    const [{ computer, engines }, harnesses] = await Promise.all([
      this.#engineDetector.detect(),
      this.#harnessDetector.detect(),
    ]);
    return {
      fileProblem: this.#settings.findFileProblem(),
      roles: this.#team.listStandardRoles().map((role) => ({
        id: role.id,
        title: role.title,
        modelId: this.#modelChooser.readRoleModelId(role),
      })),
      ownAgents: this.#settings.read().ownAgents,
      readyTeams: this.#team.listReadyTeams(),
      skills: this.#skillShelf.readInfo(),
      apps: await this.#appKeeper.readInfo(),
      limits: this.#settings.read().limits,
      mainColour: this.#settings.read().mainColour,
      showsOffice: this.#settings.read().showsOffice,
      providers: this.#modelChooser
        .listProviders()
        .map(({ provider, models }) => {
          const setupProblem = provider.findSetupProblem();
          return {
            id: provider.id,
            label: provider.label,
            logoAddress: this.#logoShelf.findAddress(provider.id),
            needs: findProviderNeed(models),
            setupProblem,
            models: (setupProblem === null
              ? models
              : this.#addChosenModels(models, provider.id)
            ).map((model) => this.#addLogo(model)),
          };
        })
        .filter(({ models }) => models.length > 0),
      computer,
      engines,
      harnesses,
      webKit: this.#webKit.readState(),
    };
  }

  #addLogo(model: ModelEntry): ModelChoice {
    return {
      ...model,
      logoAddress: model.runsLocally
        ? this.#logoShelf.findModelAddress(model.providerModelId)
        : null,
    };
  }

  #addChosenModels(models: ModelEntry[], providerId: string): ModelEntry[] {
    const ownRoles = this.#team.listOwnRoles().map(({ role }) => role);
    const chosenModels = [...this.#team.listStandardRoles(), ...ownRoles].flatMap(
      (role) => this.#modelChooser.findRoleModel(role)?.model ?? [],
    );
    const ofProvider = chosenModels.filter((model) => model.providerId === providerId);
    return [...new Map([...models, ...ofProvider].map((model) => [model.id, model])).values()];
  }

  save(settings: Settings): CommandResult {
    const { roleModels, ownAgents } = settings;
    const unknownModelId = [
      ...Object.values(roleModels),
      ...ownAgents.map(({ modelId }) => modelId),
    ].find((modelId) => !this.#modelChooser.hasModel(modelId));
    return unknownModelId === undefined
      ? this.#settings.save(settings)
      : refuseUnknownModel(unknownModelId);
  }

  saveLeadModel(modelId: string): CommandResult {
    if (this.#settings.findFileProblem() !== null) {
      return { ok: false, message: 'The settings file has a problem. Open Settings to fix it first.' };
    }
    if (!this.#modelChooser.hasModel(modelId)) return refuseUnknownModel(modelId);
    const settings = this.#settings.read();
    return this.#settings.save({
      ...settings,
      roleModels: { ...settings.roleModels, orchestrator: modelId },
    });
  }
}

function findProviderNeed(models: ModelEntry[]): ProviderNeed {
  if (models.some(({ usesPlan }) => usesPlan)) return 'signIn';
  return models.some(({ runsLocally }) => !runsLocally) ? 'key' : 'nothing';
}
