import type { LocalModelState } from '../shared/engines.ts';
import type { SettingsInfo } from '../shared/settings.ts';
import { askMica, type Reply } from './micaConnection.ts';

export type TerminalModel = {
  id: string;
  label: string;
  sourceLabel: string;
  localState: LocalModelState | null;
  problem: string | null;
};

export type WantedModel = { modelName: string; engineName: string | null };

type ModelSource = { id: string; label: string; problem: string | null; models: TerminalModel[] };

type Search = { sources: ModelSource[]; modelName: string; matches: TerminalModel[] };

async function readSources(): Promise<Reply<ModelSource[]>> {
  const settings = await askMica<SettingsInfo>('/api/settings');
  if (!settings.ok) return settings;
  const states = await askMica<Record<string, LocalModelState>>('/api/local-models');
  if (!states.ok) return states;
  const { providers, engines } = settings.value;
  const sourcesWithModels = providers.map(({ id, label, setupProblem, models }) => ({
    id,
    label,
    problem: setupProblem,
    models: models.map((model) => {
      const localState = states.value[model.id] ?? null;
      const missingText = localState === 'missing' ? `${model.label} is not downloaded.` : null;
      return {
        id: model.id,
        label: model.label,
        sourceLabel: label,
        localState,
        problem: setupProblem ?? missingText,
      };
    }),
  }));
  const emptyEngines = engines
    .filter((engine) => !providers.some(({ id }) => id === engine.id))
    .map(({ id, label, stateText }) => ({ id, label, problem: stateText, models: [] }));
  return { ok: true, value: [...sourcesWithModels, ...emptyEngines] };
}

export async function describeModels(engineName: string | null): Promise<Reply<string>> {
  const reading = await readSources();
  if (!reading.ok) return reading;
  const sources =
    engineName === null
      ? reading.value.filter(({ models }) => models.length > 0)
      : findSources(reading.value, engineName);
  if (sources.length === 0) return refuseUnknownEngine(engineName ?? '', reading.value);
  const readyParts = sources
    .map(({ label, models }) => ({ label, readyModels: models.filter(isReady) }))
    .filter(({ readyModels }) => readyModels.length > 0)
    .map(({ label, readyModels }) => [label, ...listNames(readyModels)].join('\n'));
  const needs = sources.flatMap(({ label, problem, models }) =>
    [problem, ...models.map((model) => model.problem)]
      .filter((text) => text !== null)
      .map((text) => `  ${label}: ${text}`),
  );
  const needsPart = ['Not ready', ...new Set(needs)].join('\n');
  const parts = [...readyParts, ...(needs.length > 0 ? [needsPart] : [])];
  return { ok: true, value: parts.join('\n\n') };
}

export async function findModel({
  modelName,
  engineName,
}: WantedModel): Promise<Reply<TerminalModel>> {
  const reading = await readSources();
  if (!reading.ok) return reading;
  const sources = reading.value;
  const searchesByEngine =
    engineName === null
      ? [searchModel(findSources(sources, modelName), '')]
      : [
          searchModel(findSources(sources, engineName), modelName),
          searchModel(findSources(sources, modelName), engineName),
        ];
  const searches =
    engineName === null ? [searchModel(sources, modelName), ...searchesByEngine] : searchesByEngine;
  const found = searches.find(({ matches }) => matches.length > 0);
  if (found) return chooseOnlyMatch(found, sources);
  const missed = searchesByEngine.find((search) => search.sources.length > 0);
  if (missed) return { ok: false, message: explainMissingModel(missed, sources) };
  if (engineName !== null) return refuseUnknownEngine(engineName, sources);
  const message = `Mica has no model "${modelName}". Type "mica models" to see them all, or "mica help" for the commands.`;
  return { ok: false, message };
}

function findSources(sources: ModelSource[], typedName: string): ModelSource[] {
  const wanted = simplifyName(typedName);
  if (wanted === '') return [];
  const listSimpleNames = ({ id, label }: ModelSource) => [id, label].map(simplifyName);
  const sameName = sources.filter((source) => listSimpleNames(source).includes(wanted));
  return sameName.length > 0
    ? sameName
    : sources.filter((source) => listSimpleNames(source).some((name) => name.startsWith(wanted)));
}

function simplifyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function searchModel(sources: ModelSource[], modelName: string): Search {
  const models = sources.flatMap((source) => source.models);
  return { sources, modelName, matches: listMatches(models, modelName) };
}

function listMatches(models: TerminalModel[], typedName: string): TerminalModel[] {
  const wanted = typedName.toLowerCase();
  const isWholeName = ({ id, label }: TerminalModel) =>
    [id, label].some((name) => name.toLowerCase() === wanted);
  const isEndOfName = ({ id }: TerminalModel) =>
    ['-', '/'].some((separator) => id.toLowerCase().endsWith(separator + wanted));
  const isPartOfName = ({ id, label, sourceLabel }: TerminalModel) =>
    [id, label, sourceLabel].some((name) => name.toLowerCase().includes(wanted));

  const readyModels = models.filter(isReady);
  const matches = [
    models.filter(isWholeName),
    readyModels.filter(isEndOfName),
    readyModels.filter(isPartOfName),
    models.filter(isPartOfName),
  ].find(({ length }) => length > 0);
  return matches ?? [];
}

function chooseOnlyMatch(
  { matches, modelName }: Search,
  allSources: ModelSource[],
): Reply<TerminalModel> {
  const [model, ...others] = matches;
  if (!model || others.length > 0) {
    const reason = modelName === '' ? 'There is' : `"${modelName}" fits`;
    const names = listNames(matches).join('\n');
    return { ok: false, message: `${reason} more than one model. Choose one:\n${names}` };
  }
  if (model.problem === null) return { ok: true, value: model };
  const reason = `${model.label} is not ready. ${model.problem}`;
  return { ok: false, message: reason + suggestReadyModels(modelName, allSources) };
}

function explainMissingModel({ sources, modelName }: Search, allSources: ModelSource[]): string {
  const readyModels = sources.flatMap(({ models }) => models).filter(isReady);
  const labels = sources.map(({ label }) => label).join(', ');
  const reasons =
    readyModels.length > 0
      ? [`There is no "${modelName}" in ${labels}. These models are there:`, ...listNames(readyModels)]
      : sources.map((source) => `${source.label} is not ready. ${findProblem(source)}`);
  return reasons.join('\n') + suggestReadyModels(modelName, allSources);
}

function suggestReadyModels(modelName: string, sources: ModelSource[]): string {
  if (modelName === '') return '';
  const readySources = sources.map((source) => ({
    ...source,
    models: source.models.filter(isReady),
  }));
  const { matches } = searchModel(readySources, modelName);
  if (matches.length === 0) return '';
  return `\n\nThese fit "${modelName}" and are ready:\n${listNames(matches).join('\n')}`;
}

function findProblem({ problem, models }: ModelSource): string {
  return [problem, ...models.map((model) => model.problem)].find((text) => text !== null) ?? '';
}

function refuseUnknownEngine(
  engineName: string,
  sources: ModelSource[],
): { ok: false; message: string } {
  const labels = sources.map(({ label }) => label).join(', ');
  return { ok: false, message: `Mica has no engine "${engineName}". It knows: ${labels}.` };
}

function isReady({ problem }: TerminalModel): boolean {
  return problem === null;
}

function listNames(models: TerminalModel[]): string[] {
  const width = Math.max(...models.map(({ id }) => id.length));
  return models.map(({ id, label, localState }) => {
    const loadedMark = localState === 'loaded' ? ' (loaded)' : '';
    return `  ${id.padEnd(width)}  ${label}${loadedMark}`;
  });
}
