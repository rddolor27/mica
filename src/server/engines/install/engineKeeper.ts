import { join } from 'node:path';
import type {
  EngineAction,
  EngineDownload,
  EngineInstallation,
  InstallationState,
} from '../../../shared/engines.ts';
import type { CommandResult } from '../../requirementsFlow.ts';
import type { Engine, RecipeFile } from '../engine.ts';
import { readFileName, readHost } from './downloadFile.ts';
import { EngineInstaller, type InstallProgress } from './engineInstaller.ts';
import { EngineStarter } from './engineStarter.ts';
import { FolderBin } from './folderBin.ts';
import { describeCommand } from './recipeCommand.ts';

const FITTING_STATES: Record<EngineAction, InstallationState[]> = {
  install: ['notInstalled', 'paused', 'handedOver'],
  pause: ['installing'],
  start: ['installed'],
  stop: ['started'],
  remove: ['paused', 'installed'],
};

export class EngineKeeper {
  readonly #enginesFolder: string;
  readonly #installer: EngineInstaller;
  readonly #starter = new EngineStarter();

  constructor(enginesFolder: string) {
    this.#enginesFolder = enginesFolder;
    const bin = new FolderBin(join(enginesFolder, '.deleted'));
    this.#installer = new EngineInstaller(bin);
    void bin.empty();
  }

  describe({ id, recipe }: Engine): EngineInstallation | null {
    if (!recipe) return null;
    const folder = join(this.#enginesFolder, id);
    const progress = this.#installer.readProgress(recipe, folder);
    const state = this.#findState(progress, folder);
    return {
      state,
      step: progress.step,
      canPause: progress.canPause,
      problem: state === 'installed' ? this.#starter.readProblem(folder) : progress.problem,
      downloads: listDownloads(progress.missingFiles),
      alsoGets: recipe.prepare?.what ?? '',
      doneBytes: progress.doneBytes,
      totalBytes: sumSizes(recipe.files),
      usesInstaller: recipe.silentInstall !== undefined,
      folder,
    };
  }

  async run(engine: Engine, action: EngineAction): Promise<CommandResult> {
    const { id, label, address, recipe } = engine;
    const installation = this.describe(engine);
    if (!recipe || !installation || !isFitting(action, installation)) {
      return { ok: false, message: `${label} can't do that now. Open Settings again.` };
    }
    const folder = join(this.#enginesFolder, id);
    switch (action) {
      case 'install':
        this.#installer.install(recipe, folder);
        break;
      case 'pause':
        await this.#installer.pause(folder);
        break;
      case 'start':
        if (recipe.start) await this.#starter.start(describeCommand(recipe.start, folder), address);
        break;
      case 'stop':
        await this.#starter.stop(folder);
        break;
      case 'remove': {
        const problem = await this.#installer.remove(folder);
        if (problem !== null) return { ok: false, message: problem };
        break;
      }
    }
    return { ok: true };
  }

  #findState(progress: InstallProgress, folder: string): InstallationState {
    if (progress.isWorking) return 'installing';
    if (this.#starter.isStarted(folder)) return 'started';
    if (progress.isComplete) return 'installed';
    if (progress.isHandedOver) return 'handedOver';
    return progress.doneBytes > 0 ? 'paused' : 'notInstalled';
  }
}

function isFitting(action: EngineAction, { state, canPause }: EngineInstallation): boolean {
  return FITTING_STATES[action].includes(state) && (action !== 'pause' || canPause);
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
