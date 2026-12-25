import type { ProviderInfo, SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { showModelChoices } from '../settings/modelSelect.ts';

let providers: ProviderInfo[] = [];
let leadModelId = '';
let select: HTMLSelectElement | null = null;
let wantedModelId: string | null = null;

export function showPromptModels(info: SettingsInfo): void {
  providers = info.providers;
  leadModelId = info.roles.find(({ id }) => id === 'orchestrator')?.modelId ?? '';
  showChoices(select?.value || wantedModelId);
}

export function createPromptModelField(firstModelId: string | null): HTMLElement {
  wantedModelId = firstModelId;
  select = createElement(
    'select',
    { ariaLabel: 'Model', title: 'The model that answers', disabled: true },
    createElement('option', { value: '', textContent: 'Looking for models' }),
  );
  if (providers.length > 0) showChoices(firstModelId);
  return createElement('div', { className: 'model-field' }, select);
}

export function readPromptModelId(): string {
  return select?.value ?? '';
}

function showChoices(modelId: string | null): void {
  if (select) showModelChoices(select, providers, modelId ?? leadModelId);
}
