import { findFamily, findMaker } from '../../shared/modelMakers.ts';
import type { TeamInfo } from '../../shared/teamInfo.ts';
import type { TokenRecord } from '../../shared/tokenUsage.ts';
import { createElement } from '../dom.ts';
import { createChoice } from './choice.ts';

const OTHER_MAKER = 'Other';

export type ModelNames = Pick<TeamInfo, 'modelLabels' | 'modelMakers'>;

export type ChosenModels = { records: TokenRecord[]; modelsName: string | null };

type Option = { label: string; name: string | null };

type ModelKind = { makerName: string; familyName: string; nameInSentence: string };

export function createModelFilter(showChoice: () => void) {
  let makerName: string | null = null;
  let familyName: string | null = null;
  const makerChoice = createChoice<Option>('Models', ({ name }) => {
    makerName = name;
    familyName = null;
    showChoice();
  });
  const familyChoice = createChoice<Option>('Kind of model', ({ name }) => {
    familyName = name;
    showChoice();
  });
  const element = createElement(
    'div',
    { className: 'usage-models' },
    makerChoice.element,
    familyChoice.element,
  );
  return { element, chooseModels };

  function chooseModels(records: TokenRecord[], names: ModelNames): ChosenModels {
    const modelIds = [...new Set(records.map(({ modelId }) => modelId))];
    const kinds = new Map(modelIds.map((modelId) => [modelId, findModelKind(modelId, names)]));
    showMakers([...kinds.values()], names);
    const chosenKinds = new Map([...kinds].filter(([, kind]) => isChosen(kind)));
    return {
      records: records.filter(({ modelId }) => chosenKinds.has(modelId)),
      modelsName: describeChoice([...chosenKinds.values()]),
    };
  }

  function showMakers(kinds: ModelKind[], { modelMakers }: ModelNames): void {
    const makerNames = sortNames(
      kinds.map((kind) => kind.makerName),
      modelMakers.map(({ name }) => name),
    );
    makerName = keepIfListed(makerName, makerNames);
    showOptions(makerChoice, 'All models', makerNames, makerName);

    const openMaker = makerNames.length === 1 ? makerNames[0] : makerName;
    const familyNames = sortNames(
      kinds.filter((kind) => kind.makerName === openMaker).map((kind) => kind.familyName),
      modelMakers.find(({ name }) => name === openMaker)?.families ?? [],
    );
    familyName = keepIfListed(familyName, familyNames);
    const everything = openMaker ? `All ${nameModelsOf(openMaker)}` : '';
    showOptions(familyChoice, everything, familyNames, familyName);
  }

  function isChosen(kind: ModelKind): boolean {
    return (
      (makerName === null || kind.makerName === makerName) &&
      (familyName === null || kind.familyName === familyName)
    );
  }

  function describeChoice([kind]: ModelKind[]): string | null {
    if (familyName !== null) return kind?.nameInSentence ?? null;
    return makerName === null ? null : nameModelsOf(makerName);
  }
}

function findModelKind(modelId: string, { modelLabels, modelMakers }: ModelNames): ModelKind {
  const modelName = modelId.slice(modelId.indexOf('/') + 1);
  const maker = findMaker(modelName, modelMakers);
  const family = maker && findFamily(modelName, maker);
  const label = modelLabels[modelId] ?? modelId;
  return {
    makerName: maker?.name ?? OTHER_MAKER,
    familyName: family ?? label,
    nameInSentence: maker && family ? `${maker.name} ${family}` : label,
  };
}

function nameModelsOf(makerName: string): string {
  return makerName === OTHER_MAKER ? 'other models' : `${makerName} models`;
}

function sortNames(usedNames: string[], knownNames: string[]): string[] {
  const used = new Set(usedNames);
  return [
    ...knownNames.filter((name) => used.has(name)),
    ...[...used].filter((name) => !knownNames.includes(name)).toSorted(),
  ];
}

function keepIfListed(name: string | null, names: string[]): string | null {
  return name !== null && names.includes(name) ? name : null;
}

function showOptions(
  choice: ReturnType<typeof createChoice<Option>>,
  everything: string,
  names: string[],
  chosenName: string | null,
): void {
  const options = [
    { label: everything, name: null },
    ...names.map((name) => ({ label: name, name })),
  ];
  choice.element.hidden = names.length < 2;
  choice.show(options, options.find(({ name }) => name === chosenName) ?? null);
}
