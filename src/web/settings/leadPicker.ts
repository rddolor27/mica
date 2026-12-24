import type { ModelEntry } from '../../shared/models.ts';
import type { ProviderInfo, SettingsInfo } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';
import { describeSetupProblem } from './modelText.ts';
import { saveLeadModel } from './settingsRequests.ts';

export function prepareLeadPicker(updatePage: () => Promise<unknown>): (info: SettingsInfo) => void {
  const select = findElement<HTMLSelectElement>('lead-model');
  const result = findElement('lead-result');
  let savedModelId = '';
  select.addEventListener('change', () => void chooseLead());
  return showLeadModels;

  function showLeadModels({ roles, providers }: SettingsInfo): void {
    savedModelId = roles.find(({ id }) => id === 'orchestrator')?.modelId ?? '';
    const isOffered = (provider: ProviderInfo, model: ModelEntry) =>
      provider.setupProblem === null || model.id === savedModelId;
    const groups = providers
      .map((provider) => ({
        provider,
        models: provider.models.filter((model) => isOffered(provider, model)),
      }))
      .filter(({ models }) => models.length > 0);
    const leadProvider = groups.find(({ models }) =>
      models.some(({ id }) => id === savedModelId),
    )?.provider;
    select.replaceChildren(
      ...(leadProvider ? [] : [createMissingChoice()]),
      ...groups.map(({ provider, models }) => createModelGroup(provider.label, models)),
    );
    select.value = leadProvider ? savedModelId : '';
    select.disabled = false;
    showResult(leadProvider ? describeSetupProblem(leadProvider) : '', 'problem');
  }

  async function chooseLead(): Promise<void> {
    const label = select.selectedOptions[0]?.textContent ?? '';
    const reply = await saveLeadModel(select.value);
    if (!reply.ok) {
      select.value = savedModelId;
      return showResult(reply.message, 'problem');
    }
    await updatePage();
    showResult(`${label} leads from the next task.`, 'saved');
  }

  function showResult(text: string, outcome: 'saved' | 'problem'): void {
    result.dataset.outcome = outcome;
    result.textContent = text;
  }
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
