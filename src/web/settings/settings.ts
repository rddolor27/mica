import type { SettingsInfo } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';
import { createSettingsForm } from './settingsForm.ts';
import { fetchSettings } from './settingsRequests.ts';

export function prepareSettings(refreshTeam: () => Promise<void>): void {
  const dialog = findElement<HTMLDialogElement>('settings');
  const workspace = findElement('workspace');
  const closeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Close',
  });
  let canClose = () => true;
  const closeSettings = () => {
    if (!canClose()) return;
    workspace.inert = false;
    dialog.close();
  };
  closeButton.addEventListener('click', closeSettings);
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && dialog.open) closeSettings();
  });
  findElement('open-settings').addEventListener('click', async () => {
    const reply = await fetchSettings();
    if (reply.ok) {
      const form = createSettingsForm(
        reply.value,
        hasModelProblem(reply.value) ? 'team' : 'engines',
        closeButton,
        updatePage,
      );
      canClose = form.canClose;
      dialog.replaceChildren(form.element);
    } else {
      canClose = () => true;
      dialog.replaceChildren(createLoadProblem(reply.message, closeButton));
    }
    dialog.show();
    workspace.inert = true;
    dialog.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  });
  void markSettingsProblem();

  async function updatePage(): Promise<void> {
    await Promise.all([refreshTeam(), markSettingsProblem()]);
  }
}

async function markSettingsProblem(): Promise<void> {
  const reply = await fetchSettings();
  if (!reply.ok) return;
  const needsFix = reply.value.fileProblem !== null || hasModelProblem(reply.value);
  const button = findElement('open-settings');
  button.dataset.needsFix = String(needsFix);
  button.title = needsFix ? 'Fix a problem in Settings' : 'Settings';
}

function hasModelProblem({ roles, providers }: SettingsInfo): boolean {
  const usableModelIds = providers
    .filter(({ setupProblem }) => setupProblem === null)
    .flatMap(({ models }) => models.map(({ id }) => id));
  return roles.some(({ modelId }) => !usableModelIds.includes(modelId));
}

function createLoadProblem(message: string, closeButton: HTMLButtonElement): HTMLElement {
  return createElement(
    'div',
    { className: 'settings-content' },
    createElement('h2', { textContent: 'Settings' }),
    createElement('p', { className: 'form-problem', textContent: message }),
    closeButton,
  );
}
