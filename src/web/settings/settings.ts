import type { SettingsInfo } from '../../shared/settings.ts';
import { createElement, findElement } from '../dom.ts';
import { showChatModels } from '../chat/chatModel.ts';
import type { Reply } from '../requests.ts';
import { prepareLeadPicker } from './leadPicker.ts';
import { createSettingsForm, type SectionId } from './settingsForm.ts';
import { fetchSettings, loadSample, removeSample } from './settingsRequests.ts';

export function prepareSettings(
  refreshTeam: () => Promise<void>,
  listProjectNames: () => string[],
  openGoal: (goalId: string) => void,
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
    if (canClose()) hideSettings();
  };
  closeButton.addEventListener('click', closeSettings);
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && dialog.open) closeSettings();
  });
  findElement('open-settings').addEventListener('click', () => openSettings());
  findElement('open-own-agents').addEventListener('click', () => openSettings('agents'));
  void readSettings().then(refreshTeam);

  async function openSettings(sectionId?: SectionId): Promise<void> {
    const reply = await readSettings();
    if (reply.ok) {
      const form = createSettingsForm(
        reply.value,
        listProjectNames(),
        sectionId ?? findBrokenSection(reply.value) ?? 'engines',
        closeButton,
        updatePage,
        { load: loadSampleAndOpenIt, remove: removeSampleAndShowForm },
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

  function hideSettings(): void {
    workspace.inert = false;
    dialog.close();
  }

  async function loadSampleAndOpenIt(): Promise<string | null> {
    const reply = await loadSample();
    if (!reply.ok) return reply.message;
    hideSettings();
    openGoal(reply.value.goalId);
    await refreshTeam();
    return null;
  }

  async function removeSampleAndShowForm(): Promise<string | null> {
    const reply = await removeSample();
    if (!reply.ok) return reply.message;
    await refreshTeam();
    await openSettings('sample');
    return null;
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
      showChatModels(reply.value);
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
