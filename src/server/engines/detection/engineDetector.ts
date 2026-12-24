import type {
  ComputerInfo,
  EngineAction,
  EngineInfo,
  EngineState,
  InstallationState,
} from '../../../shared/engines.ts';
import type { ModelEntry } from '../../../shared/models.ts';
import type { LogoShelf } from '../../logoShelf.ts';
import type { CommandResult } from '../../requirementsFlow.ts';
import type { Engine, EngineCatalogue, ServedModel } from '../engine.ts';
import type { EngineKeeper } from '../install/engineKeeper.ts';
import { describeKeyDemand } from '../shared/localFailures.ts';
import { findUnusableReason, shortenModelName } from '../shared/servedModels.ts';
import { askForModels, type EngineAnswer } from './askForModels.ts';
import { describeComputer, readComputer, type Computer } from './computer.ts';
import { findMetNeed, isForSpecialHardware } from './hardwareMatch.ts';

const CHECK_TIME_LIMIT_MS = 1500;

type Reading = { state: EngineState; stateText: string; usableModels: ServedModel[] };

const STARTING: Reading = {
  state: 'starting',
  stateText: 'It is still loading its model. The first time can take a few minutes.',
  usableModels: [],
};

export class EngineDetector {
  readonly #catalogue: EngineCatalogue;
  readonly #keeper: EngineKeeper;
  readonly #logoShelf: LogoShelf;
  readonly #readings = new Map<string, Reading>();
  #computer: Computer | null = null;

  constructor(catalogue: EngineCatalogue, keeper: EngineKeeper, logoShelf: LogoShelf) {
    this.#catalogue = catalogue;
    this.#keeper = keeper;
    this.#logoShelf = logoShelf;
  }

  async detect(): Promise<{ computer: ComputerInfo; engines: EngineInfo[] }> {
    this.#computer = await readComputer();
    const engines = await this.checkEngines();
    return { computer: describeComputer(this.#computer), engines };
  }

  async checkEngines(): Promise<EngineInfo[]> {
    const computer = this.#computer ?? (await readComputer());
    return Promise.all(
      this.#catalogue.engines.map((engine) => this.#checkEngine(engine, computer)),
    );
  }

  async run(engineId: string, action: EngineAction): Promise<CommandResult> {
    const engine = this.#catalogue.engines.find(({ id }) => id === engineId);
    return engine
      ? this.#keeper.run(engine, action)
      : { ok: false, message: `Mica knows no engine "${engineId}".` };
  }

  findSetupProblem(engineId: string): string | null {
    const reading = this.#readings.get(engineId);
    return reading?.state === 'running' ? null : (reading?.stateText ?? 'Not checked yet.');
  }

  listUsableModels(engineId: string): ModelEntry[] {
    const models = this.#readings.get(engineId)?.usableModels ?? [];
    return models.flatMap(({ name }) => this.findModel(`${engineId}/${name}`) ?? []);
  }

  findModel(modelId: string): ModelEntry | null {
    const engine = this.#catalogue.engines.find(({ id }) => modelId.startsWith(`${id}/`));
    if (!engine) return null;
    const modelName = modelId.slice(engine.id.length + 1);
    return {
      id: modelId,
      label: `${shortenModelName(modelName)} on ${engine.label}`,
      providerId: engine.id,
      providerModelId: modelName,
      runsLocally: true,
      usesPlan: false,
      contextTokens: null,
      maxOutputTokens: this.#catalogue.maxOutputTokens,
      pricing: null,
      webSearch: null,
      note: '',
    };
  }

  async #checkEngine(engine: Engine, computer: Computer): Promise<EngineInfo> {
    const metNeed = findMetNeed(engine.runsOn, computer);
    const answer = metNeed && (await askForModels(engine, CHECK_TIME_LIMIT_MS));
    const installation = metNeed && this.#keeper.describe(engine);
    const reading = answer
      ? this.#describeAnswer(engine, answer, installation?.state)
      : describeMisfit(engine);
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
      state,
      stateText,
      canBeChecked: state === 'running' && usableModels.length > 0,
      installation,
    };
  }

  #describeAnswer(
    engine: Engine,
    answer: EngineAnswer,
    installationState: InstallationState | undefined,
  ): Reading {
    switch (answer.state) {
      case 'silent':
        return installationState === 'started' ? STARTING : describeSilence(engine);
      case 'starting':
        return STARTING;
      case 'asksForKey':
        return { state: 'asksForKey', stateText: describeKeyDemand(engine), usableModels: [] };
      case 'running':
        return this.#describeServedModels(answer.models);
    }
  }

  #describeServedModels(models: ServedModel[]): Reading {
    const { minContextTokens } = this.#catalogue;
    const usableModels = models.filter((model) => !findUnusableReason(model, minContextTokens));
    const failedModels = usableModels.filter(({ loadProblem }) => loadProblem);
    const readyNames = usableModels
      .filter((model) => !failedModels.includes(model))
      .map(({ name }) => shortenModelName(name))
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
