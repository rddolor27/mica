import type { ProviderInfo, SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { showModelChoices } from '../settings/modelSelect.ts';

const select = createElement(
  'select',
  { ariaLabel: 'Model', title: 'The model that answers', disabled: true },
  createElement('option', { value: '', textContent: 'Looking for models' }),
);

let providers: ProviderInfo[] = [];
let leadModelId = '';
let wantedModelId: string | null = null;
let isLocked = false;

export function showChatModels(info: SettingsInfo): void {
  providers = info.providers;
  leadModelId = info.roles.find(({ id }) => id === 'orchestrator')?.modelId ?? '';
  showChoices();
}

export function createChatModelField(chooseModel: (modelId: string) => void): HTMLElement {
  select.addEventListener('change', () => {
    wantedModelId = select.value;
    chooseModel(select.value);
  });
  return createElement('div', { className: 'model-field' }, select);
}

export function showChatModel(modelId: string | null, isModelLocked: boolean): void {
  if (modelId === wantedModelId && isModelLocked === isLocked) return;
  wantedModelId = modelId;
  isLocked = isModelLocked;
  showChoices();
}

export function readChatModelId(): string {
  return select.value;
}

function showChoices(): void {
  if (providers.length === 0) return;
  showModelChoices(select, providers, wantedModelId ?? leadModelId);
  select.disabled = isLocked;
}
