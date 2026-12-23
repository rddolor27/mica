import type { SettingsInfo } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';
import { createSettingsForm } from './settingsForm.ts';
import { fetchSettings } from './settingsRequests.ts';

export function prepareSettings(refreshTeam: () => Promise<void>): void {
  const dialog = findElement<HTMLDialogElement>('settings');
  const closeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Close',
  });
  let canClose = () => true;
  closeButton.addEventListener('click', () => {
    if (canClose()) dialog.close();
  });
  dialog.addEventListener('cancel', (event) => {
    if (!canClose()) event.preventDefault();
  });
  findElement('open-settings').addEventListener('click', async () => {
    const reply = await fetchSettings();
    if (reply.ok) {
      const form = createSettingsForm(reply.value, closeButton, updatePage);
      canClose = form.canClose;
      dialog.replaceChildren(form.element);
    } else {
      canClose = () => true;
      dialog.replaceChildren(createLoadProblem(reply.message, closeButton));
    }
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('summary')?.focus();
  });
  void showProblemOnButton();

  async function updatePage(): Promise<void> {
    await Promise.all([refreshTeam(), showProblemOnButton()]);
  }
}

async function showProblemOnButton(): Promise<void> {
  const reply = await fetchSettings();
  if (!reply.ok) return;
  findElement('open-settings').textContent = needsFix(reply.value)
    ? 'Settings: fix a problem'
    : 'Settings';
}

function needsFix({ fileProblem, roles, providers }: SettingsInfo): boolean {
  const usableModelIds = providers
    .filter(({ setupProblem }) => setupProblem === null)
    .flatMap(({ models }) => models.map(({ id }) => id));
  return fileProblem !== null || roles.some(({ modelId }) => !usableModelIds.includes(modelId));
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
