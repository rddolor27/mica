import type { SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { createLimitField } from './limitField.ts';
import { createModelPicker } from './modelPicker.ts';
import { createProviderList } from './providerList.ts';
import { saveSettings } from './settingsRequests.ts';

const MODELS_TEXT =
  'A new model counts for the next task. A task that has already started stays on its model.';
const PRICE_TEXT =
  '"In" is the text the model reads. "Out" is the text it writes. A million tokens is about 750,000 words.';
const LIMITS_TEXT = 'The team stops before it goes over a limit. A new limit counts at once.';
const CONNECTIONS_TEXT =
  'A check sends one very short message to the cheapest model. With a cloud model it may cost a tiny amount. That amount is not in your spending totals.';

export function createSettingsForm(
  info: SettingsInfo,
  closeButton: HTMLButtonElement,
  afterSave: () => Promise<void>,
): HTMLElement {
  const pickers = info.roles.map((role) => createModelPicker(role, info.providers));
  const goalLimit = createLimitField('goal-limit', 'For one idea', info.limits.perGoalUsd);
  const dayLimit = createLimitField('day-limit', 'For one day, all ideas', info.limits.perDayUsd);
  const fileProblem = info.fileProblem === null ? null : createFileProblem(info.fileProblem);
  const result = createElement('p', { className: 'save-result', role: 'status' });
  const saveButton = createElement('button', {
    type: 'submit',
    className: 'button button-main',
    textContent: 'Save',
  });
  const form = createElement(
    'form',
    { noValidate: true },
    createElement(
      'div',
      { className: 'settings-content' },
      createElement('h2', { textContent: 'Settings' }),
      fileProblem,
      createSection(
        'Models',
        MODELS_TEXT,
        ...pickers.map(({ element }) => element),
        createHint(PRICE_TEXT),
      ),
      createSection(
        'Spending limits in US dollars',
        LIMITS_TEXT,
        createElement('div', { className: 'limits' }, goalLimit.element, dayLimit.element),
      ),
      createSection('Connections', CONNECTIONS_TEXT, createProviderList(info.providers)),
    ),
    createElement('div', { className: 'settings-actions' }, saveButton, closeButton, result),
  );
  form.addEventListener('input', () => showResult('none', ''));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saveButton.ariaDisabled === 'true') return;
    const [firstWrongField] = [...pickers, goalLimit, dayLimit].filter((field) => !field.check());
    if (firstWrongField) {
      firstWrongField.focus();
      return showResult('problem', 'Not saved. Correct what is marked in red.');
    }
    saveButton.ariaDisabled = 'true';
    const reply = await saveSettings({
      roleModels: Object.fromEntries(pickers.map((picker) => [picker.roleId, picker.readModelId()])),
      limits: { perGoalUsd: goalLimit.readAmountUsd(), perDayUsd: dayLimit.readAmountUsd() },
    });
    saveButton.ariaDisabled = 'false';
    if (!reply.ok) return showResult('problem', `Not saved. ${reply.message}`);
    fileProblem?.remove();
    showResult('saved', 'Saved.');
    await afterSave();
  });
  return form;

  function showResult(outcome: 'none' | 'saved' | 'problem', text: string): void {
    result.dataset.outcome = outcome;
    result.textContent = text;
  }
}

function createSection(title: string, hint: string, ...content: HTMLElement[]): HTMLElement {
  return createElement(
    'section',
    {},
    createElement('h3', { textContent: title }),
    createHint(hint),
    ...content,
  );
}

function createHint(text: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent: text });
}

function createFileProblem(problem: string): HTMLElement {
  return createElement('p', {
    className: 'file-problem',
    textContent: `${problem} The app uses its standard settings now. If you save here, a new file replaces the broken one.`,
  });
}
