import type { SettingsInfo } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';
import { showFieldModels } from '../modelField.ts';
import type { Reply } from '../requests.ts';
import { prepareLeadPicker } from './leadPicker.ts';
import { createSettingsForm, type SectionId } from './settingsForm.ts';
import { fetchSettings } from './settingsRequests.ts';

export function prepareSettings(
  refreshTeam: () => Promise<void>,
  listProjectNames: () => string[],
): void {
  const dialog = findElement<HTMLDialogElement>('settings');
  const workspace = findElement('workspace');
  const closeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Close',
  });
  const showLeadModels = prepareLeadPicker(updatePage);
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
  findElement('open-settings').addEventListener('click', () => openSettings());
  findElement('open-own-agents').addEventListener('click', () => openSettings('agents'));
  document.addEventListener('click', ({ target }) => {
    const opener = target instanceof Element && target.closest('[data-opens-settings]');
    if (!(opener instanceof HTMLElement)) return;
    const { opensSettings, folder } = opener.dataset;
    void openSettings(opensSettings as SectionId, folder);
  });
  void readSettings().then(refreshTeam);

  async function openSettings(sectionId?: SectionId, appFolder?: string): Promise<void> {
    const reply = await readSettings();
    if (reply.ok) {
      const form = createSettingsForm(
        reply.value,
        listProjectNames(),
        sectionId ?? findBrokenSection(reply.value) ?? 'engines',
        appFolder ?? null,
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
  }

  async function updatePage(): Promise<Reply<SettingsInfo>> {
    const [reply] = await Promise.all([readSettings(), refreshTeam()]);
    return reply;
  }

  async function readSettings(): Promise<Reply<SettingsInfo>> {
    const reply = await fetchSettings();
    if (reply.ok) {
      markSettingsProblem(reply.value);
      showLeadModels(reply.value);
      showFieldModels(reply.value);
    }
    return reply;
  }
}

function markSettingsProblem(info: SettingsInfo): void {
  const needsFix = info.fileProblem !== null || findBrokenSection(info) !== null;
  const button = findElement('open-settings');
  button.dataset.needsFix = String(needsFix);
  button.title = needsFix ? 'Fix a problem in Settings' : 'Settings';
}

function findBrokenSection({ roles, ownAgents, providers }: SettingsInfo): SectionId | null {
  const usableModelIds = providers
    .filter(({ setupProblem }) => setupProblem === null)
    .flatMap(({ models }) => models.map(({ id }) => id));
  const lacksModel = ({ modelId }: { modelId: string }) => !usableModelIds.includes(modelId);
  if (roles.some(lacksModel)) return 'team';
  return ownAgents.some(lacksModel) ? 'agents' : null;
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
