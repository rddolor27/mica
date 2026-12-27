import type { LocalModelState } from '../../shared/engines.ts';
import type { ModelEntry } from '../../shared/models.ts';
import type { ModelFailure } from '../model.ts';
import { type ModelChooser, refuseUnknownModel } from '../modelChooser.ts';
import type { CommandResult } from '../requirementsFlow.ts';
import {
  askForModels,
  CHECK_TIME_LIMIT_MS,
  REQUEST_TIME_LIMIT_MS,
} from './detection/askForModels.ts';
import type { EngineDetector } from './detection/engineDetector.ts';
import type { Engine, EngineCatalogue } from './engine.ts';
import {
  failAsAskingForKey,
  failAsNotDownloaded,
  failAsNotRunning,
  failAsStarting,
} from './shared/localFailures.ts';

const LOAD_TIME_LIMIT_MS = 240_000;

type LocalModel = { engine: Engine; model: ModelEntry };

export class LocalModels {
  readonly #catalogue: EngineCatalogue;
  readonly #detector: EngineDetector;
  readonly #modelChooser: ModelChooser;

  constructor(catalogue: EngineCatalogue, detector: EngineDetector, modelChooser: ModelChooser) {
    this.#catalogue = catalogue;
    this.#detector = detector;
    this.#modelChooser = modelChooser;
  }

  async listStates(): Promise<Record<string, LocalModelState>> {
    const states = await Promise.all(
      this.#modelChooser.listProviders().map(({ provider, models }) => {
        const engine = this.#findEngine(provider.id);
        return engine && models.length > 0 ? this.#readStates(engine, models) : [];
      }),
    );
    return Object.fromEntries(states.flat());
  }

  async start(modelId: string): Promise<CommandResult> {
    const found = this.#findLocalModel(modelId);
    if (!found.ok) return found;
    const { engine, model } = found;
    const signal = AbortSignal.timeout(LOAD_TIME_LIMIT_MS);
    const need = { modelName: model.providerModelId, signal };
    try {
      const failure = await this.#detector.waker.useAwake(engine, need, () =>
        this.#load(found, signal),
      );
      return failure ? { ok: false, message: failure.message } : { ok: true };
    } catch (error) {
      if (!signal.aborted) throw error;
      return { ok: false, message: `${model.label} is still loading. Try again in a few minutes.` };
    }
  }

  async stop(modelId: string): Promise<CommandResult> {
    const found = this.#findLocalModel(modelId);
    if (!found.ok) return found;
    const { engine, model } = found;
    if (!(await this.#detector.waker.stopUnlessUsed(engine))) {
      return {
        ok: false,
        message: `${engine.label} is working now. Wait until it is done, or stop that work first.`,
      };
    }
    const answer = await askForModels(engine, REQUEST_TIME_LIMIT_MS);
    if (answer.state === 'silent') return { ok: true };
    if (!engine.modelStore) {
      const message = `Mica did not start ${engine.label}, so it can't stop it. Close it where you opened it.`;
      return { ok: false, message };
    }
    const signal = AbortSignal.timeout(REQUEST_TIME_LIMIT_MS);
    const problem = await engine.modelStore.unload(engine, model.providerModelId, signal);
    return problem === null ? { ok: true } : { ok: false, message: problem };
  }

  async #readStates(engine: Engine, models: ModelEntry[]): Promise<[string, LocalModelState][]> {
    const [answer, { localNames }] = await Promise.all([
      askForModels(engine, CHECK_TIME_LIMIT_MS),
      this.#detector.readInstallation(engine),
    ]);
    const servedNames = answer.state === 'running' ? answer.models.map(({ name }) => name) : [];
    const loadedNames =
      engine.modelStore && answer.state === 'running'
        ? await engine.modelStore.listLoaded(engine, AbortSignal.timeout(CHECK_TIME_LIMIT_MS))
        : servedNames;
    const hereNames = [...servedNames, ...localNames];
    return models.map(({ id, providerModelId }) => {
      if (loadedNames.includes(providerModelId)) return [id, 'loaded'];
      return [id, hereNames.includes(providerModelId) ? 'ready' : 'missing'];
    });
  }

  async #load({ engine, model }: LocalModel, signal: AbortSignal): Promise<ModelFailure | null> {
    const { providerModelId: modelName, contextTokens } = model;
    const answer = await askForModels(engine, REQUEST_TIME_LIMIT_MS, signal);
    if (answer.state === 'silent') return failAsNotRunning(engine);
    if (answer.state === 'starting') return failAsStarting(engine);
    if (answer.state === 'asksForKey') return failAsAskingForKey(engine);
    if (!answer.models.some(({ name }) => name === modelName)) {
      return failAsNotDownloaded(engine, modelName);
    }
    if (!engine.modelStore) return null;
    const problem = await engine.modelStore.load(
      engine,
      modelName,
      contextTokens ?? this.#catalogue.minContextTokens,
      signal,
    );
    return problem === null ? null : { ok: false, kind: 'serverError', message: problem };
  }

  #findLocalModel(modelId: string): ({ ok: true } & LocalModel) | { ok: false; message: string } {
    const chosen = this.#modelChooser.findModelIfListed(modelId);
    if (!chosen) return refuseUnknownModel(modelId);
    const { model } = chosen;
    const engine = this.#findEngine(model.providerId);
    return engine
      ? { ok: true, engine, model }
      : {
          ok: false,
          message: `${model.label} does not run in an engine on this computer, so there is nothing to start or stop.`,
        };
  }

  #findEngine(engineId: string): Engine | undefined {
    return this.#catalogue.engines.find(({ id }) => id === engineId);
  }
}
