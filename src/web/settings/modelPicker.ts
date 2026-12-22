import type { RoleId } from '../../shared/events.ts';
import type { ModelEntry } from '../../shared/models.ts';
import type { ProviderInfo, RoleModel } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { describeModel, describeReadiness } from './modelText.ts';

export type ModelPicker = {
  roleId: RoleId;
  element: HTMLElement;
  readModelId(): string;
  check(): boolean;
  focus(): void;
};

type ModelOption = { model: ModelEntry; provider: ProviderInfo; input: HTMLInputElement };

export function createModelPicker(role: RoleModel, providers: ProviderInfo[]): ModelPicker {
  const problemId = `model-problem-${role.id}`;
  const chosenLabel = createElement('span', { className: 'model-label' });
  const chosenFacts = createElement('span', { className: 'model-facts' });
  const problem = createElement('p', { id: problemId, className: 'form-problem' });
  const options = providers.flatMap((provider) =>
    provider.models.map((model) => createOption(role, provider, model)),
  );
  const toggleText = createElement('span', { className: 'toggle-models', textContent: 'Change' });
  const list = createElement(
    'details',
    { name: 'model-list' },
    createElement('summary', {}, createElement('span', {}, chosenLabel, chosenFacts), toggleText),
    createElement(
      'div',
      { className: 'model-list' },
      ...providers.map((provider) =>
        createProviderGroup(
          provider,
          options.filter((option) => option.provider === provider),
        ),
      ),
    ),
  );
  list.addEventListener('toggle', () => {
    toggleText.textContent = list.open ? 'Done' : 'Change';
  });
  const element = createElement(
    'fieldset',
    { className: 'model-picker' },
    createElement('legend', { textContent: role.title }),
    list,
    problem,
  );
  element.setAttribute('aria-describedby', problemId);
  element.addEventListener('change', showChosenModel);
  showChosenModel();

  return {
    roleId: role.id,
    element,
    readModelId: () => findChosen()?.model.id ?? '',
    check: () => findChosen() !== undefined,
    focus() {
      list.open = true;
      options.find(({ input }) => !input.disabled)?.input.focus();
    },
  };

  function findChosen(): ModelOption | undefined {
    return options.find(({ input }) => input.checked);
  }

  function showChosenModel(): void {
    const chosen = findChosen();
    chosenLabel.textContent = chosen?.model.label ?? 'No model chosen';
    chosenFacts.textContent = chosen ? describeModel(chosen.model) : '';
    problem.textContent = chosen
      ? describeSetupProblem(chosen.provider)
      : `The model "${role.modelId}" is not in the list anymore. Choose another one.`;
  }
}

function describeSetupProblem(provider: ProviderInfo): string {
  return provider.setupProblem === null ? '' : describeReadiness(provider);
}

function createOption(role: RoleModel, provider: ProviderInfo, model: ModelEntry): ModelOption {
  const isChosen = model.id === role.modelId;
  const input = createElement('input', {
    type: 'radio',
    name: `model-${role.id}`,
    value: model.id,
    checked: isChosen,
    disabled: provider.setupProblem !== null && !isChosen,
  });
  return { model, provider, input };
}

function createProviderGroup(provider: ProviderInfo, options: ModelOption[]): HTMLElement {
  return createElement(
    'section',
    { ariaLabel: provider.label },
    createElement('h4', { textContent: provider.label }),
    createElement('p', { className: 'quiet', textContent: describeReadiness(provider) }),
    ...options.map(({ model, input }) =>
      createElement(
        'label',
        { className: 'model-choice' },
        input,
        createElement(
          'span',
          {},
          createElement('span', { className: 'model-label', textContent: model.label }),
          createElement('span', { className: 'model-facts', textContent: describeModel(model) }),
          createElement('span', { className: 'model-facts', textContent: model.note }),
        ),
      ),
    ),
  );
}
