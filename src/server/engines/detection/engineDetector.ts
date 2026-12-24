import type {
  ComputerInfo,
  EngineAction,
  EngineInfo,
  EngineInstallation,
  EngineState,
  ModelAction,
} from '../../../shared/engines.ts';
import type { ModelEntry } from '../../../shared/models.ts';
import type { LogoShelf } from '../../logoShelf.ts';
import type { CommandResult } from '../../requirementsFlow.ts';
import type { Engine, EngineCatalogue, ServedModel } from '../engine.ts';
import type { EngineKeeper } from '../install/engineKeeper.ts';
import { EngineWaker } from '../install/engineWaker.ts';
import { describeKeyDemand } from '../shared/localFailures.ts';
import { findUnusableReason, labelModel, shortenModelName } from '../shared/servedModels.ts';
import { askForModels, type EngineAnswer } from './askForModels.ts';
import { describeComputer, readComputer, type Computer } from './computer.ts';
import { findMetNeed, isForSpecialHardware } from './hardwareMatch.ts';

const CHECK_TIME_LIMIT_MS = 1500;

type Reading = { state: EngineState; stateText: string; usableModels: ServedModel[] };

const STARTING: Omit<Reading, 'usableModels'> = {
  state: 'starting',
  stateText: 'It is still loading its model. The first time can take a few minutes.',
};

const READY_TEXT = 'It starts when an agent needs it. The first answer then takes a little longer.';

export class EngineDetector {
  readonly waker: EngineWaker;
  readonly #catalogue: EngineCatalogue;
  readonly #keeper: EngineKeeper;
  readonly #logoShelf: LogoShelf;
  readonly #readings = new Map<string, Reading>();
  #computer: Computer | null = null;

  constructor(catalogue: EngineCatalogue, keeper: EngineKeeper, logoShelf: LogoShelf) {
    this.#catalogue = catalogue;
    this.#keeper = keeper;
    this.#logoShelf = logoShelf;
    this.waker = new EngineWaker(this, catalogue.sleepsAfterMinutes);
  }

  async detect(): Promise<{ computer: ComputerInfo; engines: EngineInfo[] }> {
    this.#computer = await readComputer();
    const engines = await this.checkEngines();
    return { computer: describeComputer(this.#computer), engines };
  }

  async checkEngines(): Promise<EngineInfo[]> {
    const computer = await this.#readKnownComputer();
    return Promise.all(
      this.#catalogue.engines.map((engine) => this.#checkEngine(engine, computer)),
    );
  }

  async run(engineId: string, action: EngineAction): Promise<CommandResult> {
    const engine = this.#findEngine(engineId);
    return engine
      ? this.#keeper.run(engine, await this.#readKnownComputer(), action)
      : refuseUnknownEngine(engineId);
  }

  async start(engineId: string, modelName: string | undefined): Promise<CommandResult> {
    const engine = this.#findEngine(engineId);
    if (!engine) return refuseUnknownEngine(engineId);
    this.#computer = await readComputer();
    return this.#keeper.start(engine, this.#computer, modelName);
  }

  async runModelAction(
    engineId: string,
    modelName: string,
    action: ModelAction,
  ): Promise<CommandResult> {
    const engine = this.#findEngine(engineId);
    if (!engine) return refuseUnknownEngine(engineId);
    const computer = await this.#readKnownComputer();
    const { moreModels } = await this.#checkEngine(engine, computer);
    const model = moreModels.find(({ name }) => name === modelName);
    if (!model) return { ok: false, message: `${engine.label} can't get "${modelName}" now.` };
    return this.#keeper.runModelAction(engine, computer, model, action, (user, signal, work) =>
      this.waker.useAwake(user, { signal }, work),
    );
  }

  async readInstallation(
    engine: Engine,
  ): Promise<{ installation: EngineInstallation | null; localNames: string[] }> {
    const computer = await this.#readKnownComputer();
    return {
      installation: this.#keeper.describe(engine, computer),
      localNames: this.#keeper.listLocalModels(engine, computer),
    };
  }

  findSetupProblem(engineId: string): string | null {
    const reading = this.#readings.get(engineId);
    if (!reading) return 'Not checked yet.';
    const { state, stateText, usableModels } = reading;
    return state === 'running' || usableModels.length > 0 ? null : stateText;
  }

  listUsableModels(engineId: string): ModelEntry[] {
    const models = this.#readings.get(engineId)?.usableModels ?? [];
    return models.flatMap(({ name }) => this.findModel(`${engineId}/${name}`) ?? []);
  }

  findModel(modelId: string): ModelEntry | null {
    const engine = this.#catalogue.engines.find(({ id }) => modelId.startsWith(`${id}/`));
    if (!engine) return null;
    const modelName = modelId.slice(engine.id.length + 1);
    const offer = engine.moreModels.find(({ name }) => name === modelName);
    return {
      id: modelId,
      label: `${labelModel(engine, modelName)} on ${engine.label}`,
      providerId: engine.id,
      providerModelId: modelName,
      runsLocally: true,
      usesPlan: false,
      contextTokens: null,
      maxOutputTokens: this.#catalogue.maxOutputTokens,
      pricing: null,
      webSearch: null,
      note: offer ? `Private: what it reads stays on this computer. ${offer.strength}` : '',
    };
  }

  #findEngine(engineId: string): Engine | undefined {
    return this.#catalogue.engines.find(({ id }) => id === engineId);
  }

  async #readKnownComputer(): Promise<Computer> {
    this.#computer ??= await readComputer();
    return this.#computer;
  }

  async #checkEngine(engine: Engine, computer: Computer): Promise<EngineInfo> {
    const metNeed = findMetNeed(engine.runsOn, computer);
    const answer = metNeed && (await askForModels(engine, CHECK_TIME_LIMIT_MS));
    const installation = metNeed && this.#keeper.describe(engine, computer);
    const localNames = metNeed ? this.#keeper.listLocalModels(engine, computer) : [];
    const reading = answer
      ? this.#describeAnswer(engine, answer, installation, localNames)
      : describeMisfit(engine);
    const servedNames = answer?.state === 'running' ? answer.models.map(({ name }) => name) : null;
    this.#readings.set(engine.id, reading);
    const { id, label, strength, websiteUrl } = engine;
    const { state, stateText, usableModels } = reading;
    return {
      id,
      label,
      logoAddress: this.#logoShelf.findAddress(id),
      strength,
      websiteUrl,
      isMadeForThisComputer: metNeed !== null && isForSpecialHardware(metNeed),
      isBuiltIn: engine.isBuiltIn === true,
      state,
      stateText,
      canBeChecked: state === 'ready' || (state === 'running' && usableModels.length > 0),
      installation,
      moreModels: metNeed ? this.#keeper.describeMoreModels(engine, computer, servedNames) : [],
    };
  }

  #describeAnswer(
    engine: Engine,
    answer: EngineAnswer,
    installation: EngineInstallation | null,
    localNames: string[],
  ): Reading {
    const isStartedByMica = installation?.state === 'started';
    const localModels = localNames.map((name) => ({ name, contextTokens: null }));
    const starting = { ...STARTING, usableModels: isStartedByMica ? localModels : [] };
    switch (answer.state) {
      case 'silent':
        if (isStartedByMica) return starting;
        return installation?.state === 'installed'
          ? { state: 'ready', stateText: READY_TEXT, usableModels: localModels }
          : describeSilence(engine);
      case 'starting':
        return starting;
      case 'asksForKey':
        return { state: 'asksForKey', stateText: describeKeyDemand(engine), usableModels: [] };
      case 'running': {
        const reading = this.#describeServedModels(answer.models);
        const sleepingModels = localModels.filter(
          ({ name }) => isStartedByMica && !answer.models.some((served) => served.name === name),
        );
        return { ...reading, usableModels: [...reading.usableModels, ...sleepingModels] };
      }
    }
  }

  #describeServedModels(models: ServedModel[]): Reading {
    const { minContextTokens } = this.#catalogue;
    const usableModels = models.filter((model) => !findUnusableReason(model, minContextTokens));
    const failedModels = usableModels.filter(({ loadProblem }) => loadProblem);
    const readyNames = usableModels
      .filter((model) => !failedModels.includes(model))
      .map(({ name, loadedName }) => shortenModelName(loadedName ?? name))
      .join(', ');
    const sentences = [
      readyNames ? `Running with ${readyNames}.` : 'Running.',
      models.length === 0 &&
        'It has no model ready. Download or load one. If one is loading now, open Settings again in a minute.',
      ...failedModels.map(
        ({ name, loadProblem }) => `${shortenModelName(name)} did not load: ${loadProblem}`,
      ),
      ...models.map((model) => findUnusableReason(model, minContextTokens)),
    ];
    return {
      state: 'running',
      stateText: sentences.filter(Boolean).join(' '),
      usableModels,
    };
  }
}

function refuseUnknownEngine(engineId: string): CommandResult {
  return { ok: false, message: `Mica knows no engine "${engineId}".` };
}

function describeSilence({ howToStart }: Engine): Reading {
  return {
    state: 'notRunning',
    stateText: `Works on this computer. It is not running now, or not installed. ${howToStart}`,
    usableModels: [],
  };
}

function describeMisfit({ needs }: Engine): Reading {
  return {
    state: 'cannotRunHere',
    stateText: `Can't run on this computer. It needs: ${needs}`,
    usableModels: [],
  };
}
