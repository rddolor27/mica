import type { HarnessInfo, HarnessState } from '../../shared/harnesses.ts';
import type { ModelEntry } from '../../shared/models.ts';
import type { LogoShelf } from '../logoShelf.ts';
import type { Harness, ModelList, OfferedModel, SignIn } from './harness.ts';
import { findProgram, type Program } from './shared/findProgram.ts';
import { runProgram } from './shared/runProgram.ts';

const CHECK_TIME_LIMIT_MS = 8000;

type Reading = {
  state: HarnessState;
  stateText: string;
  program: Program | null;
  offeredModels: OfferedModel[];
};

export class HarnessDetector {
  readonly #harnesses: Harness[];
  readonly #logoShelf: LogoShelf;
  readonly #readings = new Map<string, Reading>();
  readonly #openChecks = new Map<string, Promise<Reading>>();

  constructor(harnesses: Harness[], logoShelf: LogoShelf) {
    this.#harnesses = harnesses;
    this.#logoShelf = logoShelf;
  }

  async detect(): Promise<HarnessInfo[]> {
    return Promise.all(
      this.#harnesses.map(async (harness) => {
        const { id, label, strength, websiteUrl } = harness;
        const { state, stateText } = await this.#findReading(harness);
        const logoAddress = this.#logoShelf.findAddress(id);
        return { id, label, logoAddress, strength, websiteUrl, state, stateText };
      }),
    );
  }

  findSetupProblem(harnessId: string): string | null {
    const reading = this.#readings.get(harnessId);
    return reading?.state === 'ready' ? null : (reading?.stateText ?? 'Not checked yet.');
  }

  listUsableModels(harnessId: string): ModelEntry[] {
    const models = this.#readings.get(harnessId)?.offeredModels ?? [];
    return models.flatMap(({ name }) => this.findModel(`${harnessId}/${name}`) ?? []);
  }

  findModel(modelId: string): ModelEntry | null {
    const harness = this.#harnesses.find(({ id }) => modelId.startsWith(`${id}/`));
    if (!harness?.modelList || !harness.modelLimits) return null;
    const modelName = modelId.slice(harness.id.length + 1);
    const offeredModel = this.#readings
      .get(harness.id)
      ?.offeredModels.find(({ name }) => name === modelName);
    return {
      id: modelId,
      label: `${harness.modelList.nameModel(modelName)} in ${harness.label}`,
      providerId: harness.id,
      providerModelId: modelName,
      runsLocally: false,
      usesPlan: true,
      ...harness.modelLimits,
      pricing: null,
      webSearch: harness.webSearch ? { usdPerSearch: 0, reservedInputTokens: 0 } : null,
      note: offeredModel?.description ?? '',
    };
  }

  async findReadyProgram(harness: Harness): Promise<Program | null> {
    const reading = await this.#findReading(harness);
    return reading.state === 'ready' ? reading.program : null;
  }

  forgetReading(harnessId: string): void {
    this.#readings.delete(harnessId);
  }

  async #findReading(harness: Harness): Promise<Reading> {
    const lastReading = this.#readings.get(harness.id);
    if (lastReading?.state === 'ready') return lastReading;
    const openCheck = this.#openChecks.get(harness.id);
    if (openCheck) return openCheck;
    const check = this.#check(harness).finally(() => this.#openChecks.delete(harness.id));
    this.#openChecks.set(harness.id, check);
    return check;
  }

  async #check(harness: Harness): Promise<Reading> {
    const program = findProgram(harness.command);
    const reading = program
      ? await checkProgram(harness, program)
      : describeMissingProgram(harness);
    this.#readings.set(harness.id, reading);
    return reading;
  }
}

async function checkProgram(harness: Harness, program: Program): Promise<Reading> {
  const [signIn, models] = await Promise.all([
    readSignIn(harness, program),
    harness.modelList ? readModelList(harness, harness.modelList, program) : [],
  ]);
  const { state, stateText } = describeSignIn(harness, signIn);
  if (state !== 'ready' || !harness.modelList) {
    return { state, stateText, program, offeredModels: [] };
  }
  const modelsText = describeModels(harness, harness.modelList, models);
  return {
    state,
    stateText: `${stateText} ${modelsText}`,
    program,
    offeredModels: models.filter(({ needsUpdate }) => !needsUpdate),
  };
}

async function readModelList(
  harness: Harness,
  { request, readModels }: ModelList,
  program: Program,
): Promise<OfferedModel[]> {
  try {
    const signal = AbortSignal.timeout(CHECK_TIME_LIMIT_MS);
    return readModels(await runProgram(program, { ...request, signal }), harness);
  } catch {
    return [];
  }
}

function describeModels(
  { howToUpdate = '' }: Harness,
  { nameModel }: ModelList,
  models: OfferedModel[],
): string {
  if (models.length === 0) {
    return 'It did not list its models, so you can only choose what it picks by itself.';
  }
  const nameAll = (needsUpdate: boolean) =>
    models
      .filter((model) => model.needsUpdate === needsUpdate)
      .map(({ name, isRecommended }) => `${nameModel(name)}${isRecommended ? ' (recommended)' : ''}`)
      .join(', ');
  const newerModels = nameAll(true);
  const choices = `You can choose: ${nameAll(false)}.`;
  return newerModels
    ? `${choices} A newer version also has: ${newerModels}. ${howToUpdate}`.trim()
    : choices;
}

async function readSignIn(harness: Harness, program: Program): Promise<SignIn> {
  try {
    const result = await runProgram(program, {
      arguments: harness.signInCheck,
      input: '',
      signal: AbortSignal.timeout(CHECK_TIME_LIMIT_MS),
    });
    return harness.readSignIn(result);
  } catch {
    return 'unknown';
  }
}

function describeSignIn(
  { howToSignIn }: Harness,
  signIn: SignIn,
): Pick<Reading, 'state' | 'stateText'> {
  switch (signIn) {
    case 'withPlan':
      return { state: 'ready', stateText: 'You are signed in with your plan. It needs no API key.' };
    case 'nobody':
      return {
        state: 'notSignedIn',
        stateText: `It is on this computer, but nobody is signed in. ${howToSignIn}`,
      };
    case 'paidPerUse':
      return {
        state: 'paidPerUse',
        stateText: `It is signed in with an account that pays for each use, and Mica can't count that money. Use your plan instead. ${howToSignIn}`,
      };
    case 'unknown':
      return {
        state: 'signInUnknown',
        stateText:
          'It is on this computer, but it did not say if you are signed in. Update it to the newest version, then open Settings again.',
      };
  }
}

function describeMissingProgram({ howToInstall, howToSignIn }: Harness): Reading {
  return {
    state: 'notInstalled',
    stateText: `It is not on this computer. ${howToInstall} ${howToSignIn}`,
    program: null,
    offeredModels: [],
  };
}
