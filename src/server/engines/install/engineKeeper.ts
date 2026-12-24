import { join } from 'node:path';
import type {
  EngineAction,
  EngineDownload,
  EngineInstallation,
  InstallationState,
  ModelAction,
  OfferedModel,
} from '../../../shared/engines.ts';
import type { CommandResult } from '../../requirementsFlow.ts';
import type { Computer } from '../detection/computer.ts';
import type { Engine, InstallRecipe, RecipeFile } from '../engine.ts';
import { readFileName, readHost } from './downloadFile.ts';
import { EngineInstaller, type InstallProgress } from './engineInstaller.ts';
import { EngineStarter } from './engineStarter.ts';
import { chooseStandardModel, fillModel, leaveOutBigModels } from './fitRecipe.ts';
import { FolderBin } from './folderBin.ts';
import type { UseAwake } from './modelPuller.ts';
import { ModelShelf } from './modelShelf.ts';
import { describeCommand } from './recipeCommand.ts';

const FITTING_STATES: Record<EngineAction, InstallationState[]> = {
  install: ['notInstalled', 'paused', 'handedOver'],
  pause: ['installing'],
  stop: ['started'],
  remove: ['paused', 'installed'],
};

export class EngineKeeper {
  readonly #enginesFolder: string;
  readonly #installer: EngineInstaller;
  readonly #starter = new EngineStarter();
  readonly #modelShelf: ModelShelf;

  constructor(enginesFolder: string) {
    this.#enginesFolder = enginesFolder;
    const bin = new FolderBin(join(enginesFolder, '.deleted'));
    this.#installer = new EngineInstaller(bin);
    this.#modelShelf = new ModelShelf(enginesFolder, this.#installer);
    void bin.empty();
  }

  describe({ id, recipe }: Engine, computer: Computer): EngineInstallation | null {
    if (!recipe) return null;
    const folder = join(this.#enginesFolder, id);
    const fittingRecipe = leaveOutBigModels(recipe, computer);
    const progress = this.#installer.readProgress(fittingRecipe, folder);
    const state = this.#findState(progress, folder);
    return {
      state,
      step: progress.step,
      canPause: progress.canPause,
      problem: state === 'installed' ? this.#starter.readProblem(folder) : progress.problem,
      downloads: listDownloads(progress.missingFiles),
      alsoGets: recipe.prepare?.what ?? '',
      doneBytes: progress.doneBytes,
      totalBytes: sumSizes(fittingRecipe.files),
      usesInstaller: recipe.silentInstall !== undefined,
      folder,
    };
  }

  listLocalModels(engine: Engine, computer: Computer): string[] {
    const { recipe, modelStore } = engine;
    if (!recipe || !this.#isInstalled(engine, computer)) return [];
    const engineModels =
      modelStore?.listModels(join(this.#enginesFolder, engine.id)) ?? listStandardModels(recipe);
    return [...new Set([...engineModels, ...this.#modelShelf.listLocalNames(engine)])];
  }

  describeMoreModels(
    engine: Engine,
    computer: Computer,
    servedNames: string[] | null,
  ): OfferedModel[] {
    const isInstalled = this.#isInstalled(engine, computer);
    if (!isInstalled && !(engine.modelStore && servedNames)) return [];
    const localNames = servedNames ?? this.listLocalModels(engine, computer);
    const standardNames = isInstalled && engine.recipe ? listStandardModels(engine.recipe) : [];
    return this.#modelShelf
      .describe(engine, computer, localNames)
      .filter(({ name }) => !standardNames.includes(name));
  }

  async run(engine: Engine, computer: Computer, action: EngineAction): Promise<CommandResult> {
    const { id, recipe } = engine;
    const installation = this.describe(engine, computer);
    if (!recipe || !installation || !isFitting(action, installation)) return refuse(engine);
    const folder = join(this.#enginesFolder, id);
    switch (action) {
      case 'install':
        this.#installer.install(leaveOutBigModels(recipe, computer), folder);
        break;
      case 'pause':
        await this.#installer.pause(folder);
        break;
      case 'stop':
        await this.#starter.stop(folder);
        break;
      case 'remove': {
        await this.#modelShelf.pauseAll(engine);
        const problem = await this.#installer.remove(folder);
        if (problem !== null) return { ok: false, message: problem };
        break;
      }
    }
    return { ok: true };
  }

  async start(
    engine: Engine,
    computer: Computer,
    modelName: string | undefined,
  ): Promise<CommandResult> {
    const { id, address, recipe } = engine;
    if (!recipe?.start || this.describe(engine, computer)?.state !== 'installed') {
      return refuse(engine);
    }
    const model =
      (modelName && this.#modelShelf.findModel(engine, modelName)) ||
      chooseStandardModel(leaveOutBigModels(recipe, computer), computer);
    const command = fillModel(recipe.start, model);
    await this.#starter.start(describeCommand(command, join(this.#enginesFolder, id)), address);
    return { ok: true };
  }

  async runModelAction(
    engine: Engine,
    computer: Computer,
    model: OfferedModel,
    action: ModelAction,
    useAwake: UseAwake,
  ): Promise<CommandResult> {
    const isStarted = this.describe(engine, computer)?.state === 'started';
    return action === 'remove' && isStarted && !engine.modelStore
      ? { ok: false, message: `Stop ${engine.label} first. Then delete ${model.label}.` }
      : this.#modelShelf.run(engine, model, action, useAwake);
  }

  #isInstalled(engine: Engine, computer: Computer): boolean {
    const state = this.describe(engine, computer)?.state;
    return state === 'installed' || state === 'started';
  }

  #findState(progress: InstallProgress, folder: string): InstallationState {
    if (progress.isWorking) return 'installing';
    if (this.#starter.isStarted(folder)) return 'started';
    if (progress.isComplete) return 'installed';
    if (progress.isHandedOver) return 'handedOver';
    return progress.doneBytes > 0 ? 'paused' : 'notInstalled';
  }
}

function refuse({ label }: Engine): CommandResult {
  return { ok: false, message: `${label} can't do that now. Open Settings again.` };
}

function isFitting(action: EngineAction, { state, canPause }: EngineInstallation): boolean {
  return FITTING_STATES[action].includes(state) && (action !== 'pause' || canPause);
}

function listStandardModels({ files }: InstallRecipe): string[] {
  return files.flatMap(({ model }) => model?.name.split('/')[0] ?? []);
}

function listDownloads(files: RecipeFile[]): EngineDownload[] {
  const findParts = (file: RecipeFile) => files.filter(({ what }) => what === file.what);
  return files
    .filter((file) => findParts(file)[0] === file)
    .map((file) => {
      const parts = findParts(file);
      return {
        what: file.what,
        from: readHost(file),
        name: parts.length === 1 ? readFileName(file) : `${parts.length} files`,
        sizeBytes: sumSizes(parts),
        licence: file.licence,
        licenceUrl: file.licenceUrl,
      };
    });
}

function sumSizes(files: RecipeFile[]): number {
  return files.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
}
