import type { ModelChoice, ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { describeModel, describeReadiness, describeSetupProblem } from './modelText.ts';

export type ModelNeed = { id: string; title: string; modelId: string };

export type ModelPicker = {
  element: HTMLElement;
  readModelId(): string;
  showProviders(providers: ProviderInfo[]): void;
  check(): boolean;
  focus(): void;
};

type ModelOption = { model: ModelChoice; provider: ProviderInfo; input: HTMLInputElement };

export function createModelPicker(
  need: ModelNeed,
  firstProviders: ProviderInfo[],
): ModelPicker {
  const problemId = `model-problem-${need.id}`;
  const chosenLogo = createElement('span', { className: 'chosen-logo' });
  const chosenLabel = createElement('span', { className: 'model-label' });
  const chosenFacts = createElement('span', { className: 'model-facts' });
  const problem = createElement('p', { id: problemId, className: 'form-problem' });
  let options: ModelOption[] = [];
  let wantedModelId = need.modelId;
  const groups = createElement('div', { className: 'model-list' });
  const toggleText = createElement('span', { className: 'toggle-models', textContent: 'Change' });
  const list = createElement(
    'details',
    { name: 'model-list' },
    createElement(
      'summary',
      {},
      chosenLogo,
      createElement('span', {}, chosenLabel, chosenFacts),
      toggleText,
    ),
    groups,
  );
  list.addEventListener('toggle', () => {
    toggleText.textContent = list.open ? 'Hide' : 'Change';
  });
  const element = createElement(
    'fieldset',
    { className: 'model-picker' },
    createElement('legend', { textContent: need.title }),
    list,
    problem,
  );
  element.setAttribute('aria-describedby', problemId);
  element.addEventListener('change', () => {
    wantedModelId = findChosen()?.model.id ?? wantedModelId;
    showChosenModel();
  });
  showProviders(firstProviders);

  return {
    element,
    readModelId: () => findChosen()?.model.id ?? '',
    showProviders,
    check: () => findChosen() !== undefined,
    focus() {
      list.open = true;
      options.find(({ input }) => !input.disabled)?.input.focus();
    },
  };

  function showProviders(providers: ProviderInfo[]): void {
    options = providers.flatMap((provider) =>
      provider.models.map((model) =>
        createOption({ ...need, modelId: wantedModelId }, provider, model),
      ),
    );
    groups.replaceChildren(
      ...providers.map((provider) =>
        createProviderGroup(
          provider,
          options.filter((option) => option.provider === provider),
        ),
      ),
    );
    showChosenModel();
  }

  function findChosen(): ModelOption | undefined {
    return options.find(({ input }) => input.checked);
  }

  function showChosenModel(): void {
    const chosen = findChosen();
    const logo = chosen && createLogo(chosen.model.logoAddress ?? chosen.provider.logoAddress);
    chosenLogo.replaceChildren(...(logo ? [logo] : []));
    chosenLabel.textContent = chosen?.model.label ?? 'No model chosen';
    chosenFacts.textContent = chosen ? describeModel(chosen.model) : '';
    problem.textContent = chosen
      ? describeSetupProblem(chosen.provider)
      : `The model "${wantedModelId}" is not in the list anymore. Choose another one.`;
  }
}

function createOption(need: ModelNeed, provider: ProviderInfo, model: ModelChoice): ModelOption {
  const isChosen = model.id === need.modelId;
  const input = createElement('input', {
    type: 'radio',
    name: `model-${need.id}`,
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
    createElement('h4', {}, createLogo(provider.logoAddress), provider.label),
    createElement('p', { className: 'quiet', textContent: describeReadiness(provider) }),
    ...options.map(({ model, input }) =>
      createElement(
        'label',
        { className: 'model-choice' },
        input,
        createLogo(model.logoAddress),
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

function createLogo(address: string | null): HTMLElement | false {
  return address !== null && createElement('img', { className: 'model-logo', src: address, alt: '' });
}
