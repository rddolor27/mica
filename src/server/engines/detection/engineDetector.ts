import type { ComputerInfo, EngineInfo, EngineState } from '../../../shared/engines.ts';
import type { ModelEntry } from '../../../shared/models.ts';
import type { Engine, EngineCatalogue, ServedModel } from '../engine.ts';
import { describeKeyDemand } from '../shared/localFailures.ts';
import { describeSmallContext, isContextTooSmall, shortenModelName } from '../shared/servedModels.ts';
import { askForModels, type EngineAnswer } from './askForModels.ts';
import { describeComputer, readComputer, type Computer } from './computer.ts';
import { findMetNeed, isForSpecialHardware } from './hardwareMatch.ts';

const CHECK_TIME_LIMIT_MS = 1500;

type Reading = { state: EngineState; stateText: string; usableModels: ServedModel[] };

export class EngineDetector {
  readonly #catalogue: EngineCatalogue;
  readonly #readings = new Map<string, Reading>();

  constructor(catalogue: EngineCatalogue) {
    this.#catalogue = catalogue;
  }

  async detect(): Promise<{ computer: ComputerInfo; engines: EngineInfo[] }> {
    const computer = await readComputer();
    const engines = await Promise.all(
      this.#catalogue.engines.map((engine) => this.#checkEngine(engine, computer)),
    );
    return { computer: describeComputer(computer), engines };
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
      contextTokens: null,
      maxOutputTokens: this.#catalogue.maxOutputTokens,
      pricing: null,
      webSearch: null,
      note: '',
    };
  }

  async #checkEngine(engine: Engine, computer: Computer): Promise<EngineInfo> {
    const metNeed = findMetNeed(engine.runsOn, computer);
    const reading = metNeed
      ? this.#describeAnswer(engine, await askForModels(engine, CHECK_TIME_LIMIT_MS))
      : describeMisfit(engine);
    this.#readings.set(engine.id, reading);
    const { id, label, strength, websiteUrl } = engine;
    const { state, stateText, usableModels } = reading;
    return {
      id,
      label,
      strength,
      websiteUrl,
      isMadeForThisComputer: metNeed !== null && isForSpecialHardware(metNeed),
      state,
      stateText,
      canBeChecked: state === 'running' && usableModels.length > 0,
    };
  }

  #describeAnswer(engine: Engine, answer: EngineAnswer): Reading {
    switch (answer.state) {
      case 'silent':
        return {
          state: 'notRunning',
          stateText: `Works on this computer. It is not running now, or not installed. ${engine.howToStart}`,
          usableModels: [],
        };
      case 'starting':
        return {
          state: 'starting',
          stateText: 'Starting. It is still loading its model. Open Settings again in a minute.',
          usableModels: [],
        };
      case 'asksForKey':
        return { state: 'asksForKey', stateText: describeKeyDemand(engine), usableModels: [] };
      case 'running':
        return this.#describeServedModels(answer.models);
    }
  }

  #describeServedModels(models: ServedModel[]): Reading {
    const { minContextTokens } = this.#catalogue;
    const smallModels = models.filter((model) => isContextTooSmall(model, minContextTokens));
    const usableModels = models.filter((model) => !smallModels.includes(model));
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
      ...smallModels.map((model) => describeSmallContext(model, minContextTokens)),
    ];
    return {
      state: 'running',
      stateText: sentences.filter((sentence) => sentence !== false).join(' '),
      usableModels,
    };
  }
}

function describeMisfit({ needs }: Engine): Reading {
  return {
    state: 'cannotRunHere',
    stateText: `Can't run on this computer. It needs: ${needs}`,
    usableModels: [],
  };
}
