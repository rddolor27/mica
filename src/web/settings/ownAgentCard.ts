import { createOwnAgentId } from '../../shared/agents.ts';
import {
  findAgentNameProblem,
  MAX_AGENT_INSTRUCTIONS_LENGTH,
  MAX_AGENT_NAME_LENGTH,
  MAX_JOB_LENGTH,
  type OwnAgent,
} from '../../shared/ownAgents.ts';
import { FIRST_PROJECT } from '../../shared/projects.ts';
import type { ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { createPortrait } from '../office/portrait.ts';
import { createModelPicker } from './modelPicker.ts';
import { createSwitchRow } from './switchRow.ts';

const EVERY_PROJECT = '';

export type OwnAgentCard = {
  element: HTMLElement;
  readAgent(): OwnAgent;
  showProviders(providers: ProviderInfo[]): void;
  check(agent: OwnAgent, allAgents: OwnAgent[]): boolean;
  hasProblem(): boolean;
  focus(): void;
};

export function createOwnAgentCard(
  id: string,
  agent: OwnAgent,
  projectNames: string[],
  providers: ProviderInfo[],
  remove: () => void,
): OwnAgentCard {
  const name = createTextField(
    `${id}-name`,
    'Name',
    '',
    createElement('input', {
      type: 'text',
      maxLength: MAX_AGENT_NAME_LENGTH,
      placeholder: 'Market researcher',
      value: agent.name,
    }),
  );
  const job = createTextField(
    `${id}-job`,
    'What does it do?',
    'The orchestrator reads this when it decides who gets a task.',
    createElement('textarea', {
      rows: 2,
      maxLength: MAX_JOB_LENGTH,
      placeholder: 'Finds and compares competitors, prices and customers.',
      value: agent.job,
    }),
  );
  const instructions = createTextField(
    `${id}-instructions`,
    'How should it work?',
    'You can leave this empty. Say what is important to you, what it must always do, and what it must leave out.',
    createElement('textarea', {
      rows: 4,
      maxLength: MAX_AGENT_INSTRUCTIONS_LENGTH,
      placeholder: 'Always compare at least three competitors in a list. Give prices in pesos.',
      value: agent.instructions,
    }),
  );
  const place = createPlaceChoice(`${id}-place`, agent.project, projectNames);
  const search = createSwitchRow(
    'May look things up on the web',
    'Works with models that can search the web, at most five times for each task.',
    agent.canSearchWeb,
  );
  const picker = createModelPicker({ id, title: 'Model', modelId: agent.modelId }, providers);
  const title = createElement('span', { className: 'own-agent-name' });
  const summaryText = createElement('span', { className: 'own-agent-job' });
  const face = createElement('span', { className: 'own-agent-face' });
  const removeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Remove this agent',
  });
  removeButton.addEventListener('click', remove);
  const card = createElement(
    'details',
    { className: 'own-agent', open: agent.name === '' },
    createElement(
      'summary',
      {},
      face,
      createElement('span', { className: 'own-agent-text' }, title, summaryText),
    ),
    createElement(
      'div',
      { className: 'own-agent-fields' },
      name.element,
      job.element,
      instructions.element,
      place.element,
      search.element,
      picker.element,
      removeButton,
    ),
  );
  const fields = [name, job, picker];
  card.addEventListener('input', showSummary);
  showSummary();

  return {
    element: createElement('li', {}, card),
    readAgent,
    showProviders: picker.showProviders,
    check(readAgentNow, allAgents) {
      name.showProblem(findAgentNameProblem(readAgentNow, allAgents));
      job.showProblem(readAgentNow.job === '' ? 'Say in a sentence what this agent does.' : null);
      return fields.every((field) => field.check());
    },
    hasProblem: () => fields.some((field) => !field.check()),
    focus() {
      card.open = true;
      (fields.find((field) => !field.check()) ?? name).focus();
      card.scrollIntoView({ block: 'nearest' });
    },
  };

  function readAgent(): OwnAgent {
    const project = place.select.value;
    return {
      name: name.readText().replace(/\s+/g, ' '),
      job: job.readText(),
      instructions: instructions.readText(),
      modelId: picker.readModelId(),
      canSearchWeb: search.input.checked,
      ...(project === EVERY_PROJECT ? {} : { project }),
    };
  }

  function showSummary(): void {
    const shown = readAgent();
    if (title.textContent !== shown.name || !face.hasChildNodes()) {
      face.replaceChildren(createPortrait(createOwnAgentId(shown.name)));
    }
    title.textContent = shown.name || 'New agent';
    summaryText.textContent = shown.project ? `Only in ${shown.project}` : 'In every project';
  }
}

type TextField = {
  element: HTMLElement;
  readText(): string;
  showProblem(problem: string | null): void;
  check(): boolean;
  focus(): void;
};

function createTextField(
  id: string,
  label: string,
  hint: string,
  input: HTMLInputElement | HTMLTextAreaElement,
): TextField {
  const problemId = `${id}-problem`;
  const problemText = createElement('p', { id: problemId, className: 'form-problem' });
  input.id = id;
  input.autocomplete = 'off';
  input.setAttribute('aria-describedby', problemId);
  input.addEventListener('input', () => showProblem(null));
  return {
    element: createElement(
      'div',
      {},
      createElement('label', { htmlFor: id, textContent: label }),
      hint !== '' && createElement('p', { className: 'quiet', textContent: hint }),
      input,
      problemText,
    ),
    readText: () => input.value.trim(),
    showProblem,
    check: () => input.ariaInvalid !== 'true',
    focus: () => input.focus(),
  };

  function showProblem(problem: string | null): void {
    input.ariaInvalid = String(problem !== null);
    problemText.textContent = problem ?? '';
  }
}

function createPlaceChoice(
  id: string,
  chosenProject: string | undefined,
  projectNames: string[],
): { element: HTMLElement; select: HTMLSelectElement } {
  const knownNames = projectNames.length > 0 ? projectNames : [FIRST_PROJECT];
  const names = new Set([...knownNames, ...(chosenProject ? [chosenProject] : [])]);
  const select = createElement(
    'select',
    { id },
    createElement('option', { value: EVERY_PROJECT, textContent: 'In every project' }),
    ...[...names].map((name) =>
      createElement('option', {
        value: name,
        textContent: `Only in ${name}`,
        selected: name === chosenProject,
      }),
    ),
  );
  return {
    element: createElement(
      'div',
      {},
      createElement('label', { htmlFor: id, textContent: 'Where does it work?' }),
      select,
    ),
    select,
  };
}
