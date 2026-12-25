import type { ModelEntry } from '../../shared/models.ts';
import type { ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';

export function showModelChoices(
  select: HTMLSelectElement,
  providers: ProviderInfo[],
  chosenModelId: string,
): ProviderInfo | undefined {
  const isOffered = (provider: ProviderInfo, model: ModelEntry) =>
    provider.setupProblem === null || model.id === chosenModelId;
  const groups = providers
    .map((provider) => ({
      provider,
      models: provider.models.filter((model) => isOffered(provider, model)),
    }))
    .filter(({ models }) => models.length > 0);
  const chosenProvider = groups.find(({ models }) =>
    models.some(({ id }) => id === chosenModelId),
  )?.provider;
  select.replaceChildren(
    ...(chosenProvider ? [] : [createMissingChoice()]),
    ...groups.map(({ provider, models }) => createModelGroup(provider.label, models)),
  );
  select.value = chosenProvider ? chosenModelId : '';
  select.disabled = false;
  return chosenProvider;
}

function createMissingChoice(): HTMLOptionElement {
  return createElement('option', { value: '', disabled: true, textContent: 'Choose a model' });
}

function createModelGroup(label: string, models: ModelEntry[]): HTMLOptGroupElement {
  return createElement(
    'optgroup',
    { label },
    ...models.map(({ id, label: modelLabel }) =>
      createElement('option', { value: id, textContent: modelLabel }),
    ),
  );
}
