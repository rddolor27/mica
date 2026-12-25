import type { SettingsInfo } from '../../shared/settings.ts';
import { findElement } from '../dom.ts';
import { showModelChoices } from './modelSelect.ts';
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
    const leadProvider = showModelChoices(select, providers, savedModelId);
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
