import type { LocalModelState } from '../shared/engines.ts';
import type { SettingsInfo } from '../shared/settings.ts';
import { askMica, type Reply } from './micaConnection.ts';

export type TerminalModel = {
  id: string;
  label: string;
  providerLabel: string;
  isLoaded: boolean;
  problem: string | null;
};

export async function readModels(): Promise<Reply<TerminalModel[]>> {
  const settings = await askMica<SettingsInfo>('/api/settings');
  if (!settings.ok) return settings;
  const states = await askMica<Record<string, LocalModelState>>('/api/local-models');
  if (!states.ok) return states;
  const models = settings.value.providers.flatMap((provider) =>
    provider.models.map(({ id, label }) => ({
      id,
      label,
      providerLabel: provider.label,
      isLoaded: states.value[id] === 'loaded',
      problem:
        provider.setupProblem ??
        (states.value[id] === 'missing' ? `${label} is not downloaded.` : null),
    })),
  );
  return { ok: true, value: models };
}

export function describeModels(models: TerminalModel[]): string {
  const readyModels = models.filter(({ problem }) => problem === null);
  const groups = Map.groupBy(readyModels, ({ providerLabel }) => providerLabel);
  const readyParts = [...groups].map(([providerLabel, groupModels]) =>
    [providerLabel, ...listNames(groupModels)].join('\n'),
  );
  const needs = models.flatMap(({ providerLabel, problem }) =>
    problem === null ? [] : `  ${providerLabel}: ${problem}`,
  );
  const needsPart = ['Not ready', ...new Set(needs)].join('\n');
  return [...readyParts, ...(needs.length > 0 ? [needsPart] : [])].join('\n\n');
}

export async function findModel(typedName: string): Promise<Reply<TerminalModel>> {
  const reading = await readModels();
  return reading.ok ? chooseModel(reading.value, typedName) : reading;
}

function chooseModel(models: TerminalModel[], typedName: string): Reply<TerminalModel> {
  const wanted = typedName.toLowerCase();
  const isWholeName = ({ id, label }: TerminalModel) =>
    [id, label].some((name) => name.toLowerCase() === wanted);
  const isEndOfName = ({ id }: TerminalModel) =>
    ['-', '/'].some((separator) => id.toLowerCase().endsWith(separator + wanted));
  const isPartOfName = ({ id, label }: TerminalModel) =>
    [id, label].some((name) => name.toLowerCase().includes(wanted));

  const readyModels = models.filter(({ problem }) => problem === null);
  const matches = [
    models.filter(isWholeName),
    readyModels.filter(isEndOfName),
    readyModels.filter(isPartOfName),
    models.filter(isPartOfName),
  ].find(({ length }) => length > 0);
  const [model] = matches ?? [];
  if (!matches || !model) {
    const message = `Mica has no model "${typedName}". Type "mica models" to see them all.`;
    return { ok: false, message };
  }
  if (matches.length > 1) {
    const names = listNames(matches).join('\n');
    return { ok: false, message: `"${typedName}" fits more than one model. Choose one:\n${names}` };
  }
  return model.problem === null
    ? { ok: true, value: model }
    : { ok: false, message: `${model.label} is not ready. ${model.problem}` };
}

function listNames(models: TerminalModel[]): string[] {
  const width = Math.max(...models.map(({ id }) => id.length));
  return models.map(
    ({ id, label, isLoaded }) => `  ${id.padEnd(width)}  ${label}${isLoaded ? ' (loaded)' : ''}`,
  );
}
