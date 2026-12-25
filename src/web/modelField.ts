import type { ProviderInfo, SettingsInfo } from '../shared/settings.ts';
import { createElement } from './dom.ts';
import { showModelChoices } from './settings/modelSelect.ts';

export type ModelField = {
  element: HTMLElement;
  show(modelId: string | null, isLocked: boolean): void;
  readModelId(): string;
};

const showChoicesOfEachField: (() => void)[] = [];
let providers: ProviderInfo[] = [];
let leadModelId = '';

export function showFieldModels(info: SettingsInfo): void {
  providers = info.providers;
  leadModelId = info.roles.find(({ id }) => id === 'orchestrator')?.modelId ?? '';
  for (const showChoices of showChoicesOfEachField) showChoices();
}

export function describeMissingModel(): string {
  return providers.length === 0
    ? 'Mica is still looking for your models. Try again in a moment.'
    : 'Choose a model first.';
}

export function createModelField(chooseModel: (modelId: string) => void): ModelField {
  let wantedModelId: string | null = null;
  let isLocked = false;
  const select = createElement(
    'select',
    { ariaLabel: 'Model', title: 'The model that answers', disabled: true },
    createElement('option', { value: '', textContent: 'Looking for models' }),
  );
  select.addEventListener('change', () => {
    wantedModelId = select.value;
    chooseModel(select.value);
  });
  showChoicesOfEachField.push(showChoices);
  showChoices();

  return {
    element: createElement('div', { className: 'model-field' }, select),
    show(modelId, isModelLocked) {
      if (modelId === wantedModelId && isModelLocked === isLocked) return;
      wantedModelId = modelId;
      isLocked = isModelLocked;
      showChoices();
    },
    readModelId: () => select.value,
  };

  function showChoices(): void {
    if (providers.length === 0) return;
    showModelChoices(select, providers, wantedModelId ?? leadModelId);
    select.disabled = isLocked;
  }
}
