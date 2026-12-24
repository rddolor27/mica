import { join } from 'node:path';
import type {
  ModelAction,
  OfferedModel,
  OfferedModelState,
} from '../../../shared/engines.ts';
import type { CommandResult } from '../../requirementsFlow.ts';
import type { Computer } from '../detection/computer.ts';
import type { Engine, ModelOffer } from '../engine.ts';
import { findPlace, readFileName, readHost } from './downloadFile.ts';
import type { EngineInstaller, InstallPlan } from './engineInstaller.ts';
import { findBiggestCardMb, type LocalModel } from './fitRecipe.ts';
import { type ModelProgress, ModelPuller, type UseAwake } from './modelPuller.ts';

const MODELS_FOLDER = 'models';

const FITTING_STATES: Record<ModelAction, OfferedModelState[]> = {
  install: ['notInstalled', 'paused'],
  pause: ['installing'],
  remove: ['installed', 'paused'],
};

export class ModelShelf {
  readonly #enginesFolder: string;
  readonly #installer: EngineInstaller;
  readonly #puller = new ModelPuller();

  constructor(enginesFolder: string, installer: EngineInstaller) {
    this.#enginesFolder = enginesFolder;
    this.#installer = installer;
  }

  describe(engine: Engine, computer: Computer, localNames: string[]): OfferedModel[] {
    return engine.moreModels.map((offer) => {
      const { files, neededCardMb, ...facts } = offer;
      const progress = this.#readProgress(engine, offer, localNames);
      const state = findState(progress);
      const totalBytes = files.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
      return {
        ...facts,
        ...describeSource(offer),
        neededCardMb,
        fit: findFit(neededCardMb, computer),
        state,
        step: progress.step,
        problem: progress.problem,
        canBeRemoved: state === 'installed' || (state === 'paused' && !engine.modelStore),
        doneBytes: state === 'installed' ? totalBytes : progress.doneBytes,
        totalBytes,
      };
    });
  }

  listLocalNames(engine: Engine): string[] {
    return engine.moreModels.filter((offer) => this.#findPlace(engine, offer)).map(({ name }) => name);
  }

  findModel(engine: Engine, modelName: string): LocalModel | null {
    const offer = engine.moreModels.find(({ name }) => name === modelName);
    const place = offer && this.#findPlace(engine, offer);
    return place ? { name: modelName, place } : null;
  }

  async run(
    engine: Engine,
    { name, label, state, canBeRemoved }: OfferedModel,
    action: ModelAction,
    useAwake: UseAwake,
  ): Promise<CommandResult> {
    const offer = engine.moreModels.find((candidate) => candidate.name === name);
    const isFitting = FITTING_STATES[action].includes(state) && (action !== 'remove' || canBeRemoved);
    if (!offer || !isFitting) {
      return { ok: false, message: `${label} can't do that now. Open Settings again.` };
    }
    const { modelStore } = engine;
    const folder = this.#findFolder(engine, offer);
    switch (action) {
      case 'install':
        if (modelStore) this.#puller.pull(engine, modelStore, offer, useAwake);
        else this.#installer.install(toPlan(offer), folder);
        return { ok: true };
      case 'pause':
        await (modelStore ? this.#puller.pause(engine, offer) : this.#installer.pause(folder));
        return { ok: true };
      case 'remove': {
        const problem = await (modelStore
          ? this.#puller.remove(engine, modelStore, offer, useAwake)
          : this.#installer.remove(folder));
        return problem === null ? { ok: true } : { ok: false, message: problem };
      }
    }
  }

  async pauseAll(engine: Engine): Promise<void> {
    await Promise.all(
      engine.moreModels.map((offer) =>
        engine.modelStore
          ? this.#puller.pause(engine, offer)
          : this.#installer.pause(this.#findFolder(engine, offer)),
      ),
    );
  }

  #readProgress(engine: Engine, offer: ModelOffer, localNames: string[]): ModelProgress {
    return engine.modelStore
      ? this.#puller.readProgress(engine, offer, localNames.includes(offer.name))
      : this.#installer.readProgress(toPlan(offer), this.#findFolder(engine, offer));
  }

  #findPlace(engine: Engine, offer: ModelOffer): string | null {
    if (engine.modelStore) return null;
    const plan = toPlan(offer);
    const [file] = plan.files;
    const isComplete = this.#installer.readProgress(plan, this.#findFolder(engine, offer)).isComplete;
    return file && isComplete ? join(MODELS_FOLDER, offer.name, findPlace(file)) : null;
  }

  #findFolder({ id }: Engine, { name }: ModelOffer): string {
    return join(this.#enginesFolder, id, MODELS_FOLDER, name);
  }
}

function toPlan({ label, files, licence, licenceUrl }: ModelOffer): InstallPlan {
  return {
    files: files.map(({ url = '', sizeBytes, sha256 }) => ({
      id: 'model',
      what: label,
      url,
      sizeBytes,
      sha256,
      licence,
      licenceUrl,
    })),
  };
}

function describeSource({
  name,
  files,
  pageUrl,
}: ModelOffer): Pick<OfferedModel, 'fileName' | 'from'> {
  const from = readHost({ url: pageUrl });
  const url = files[0]?.url;
  return { fileName: url ? readFileName({ url }) : name, from };
}

function findState({ isWorking, isComplete, doneBytes }: ModelProgress): OfferedModelState {
  if (isWorking) return 'installing';
  if (isComplete) return 'installed';
  return doneBytes > 0 ? 'paused' : 'notInstalled';
}

function findFit(neededCardMb: number, computer: Computer): OfferedModel['fit'] {
  const cardMb = findBiggestCardMb(computer);
  if (cardMb === 0) return 'unknown';
  return neededCardMb <= cardMb ? 'fits' : 'tooBig';
}
