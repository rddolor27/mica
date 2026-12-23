import { FIRST_PROJECT, MAX_PROJECT_NAME_LENGTH } from '../shared/projects.ts';
import { createElement } from './dom.ts';

const NEW_PROJECT = '';

let choice: HTMLSelectElement | null = null;
let newName: HTMLInputElement | null = null;

export function createProjectFields(projectNames: string[], showChosen: () => void): HTMLElement {
  const knownNames = projectNames.length > 0 ? projectNames : [FIRST_PROJECT];
  choice = createElement(
    'select',
    { id: 'project' },
    ...knownNames.map((name) => createElement('option', { value: name, textContent: name })),
    createElement('option', { value: NEW_PROJECT, textContent: 'A new project' }),
  );
  newName = createElement('input', {
    type: 'text',
    className: 'new-project-name',
    maxLength: MAX_PROJECT_NAME_LENGTH,
    placeholder: 'Name of the new project',
    ariaLabel: 'Name of the new project',
  });
  const fields = createElement(
    'div',
    { className: 'project-fields' },
    createElement('label', { htmlFor: 'project', textContent: 'Project' }),
    choice,
    newName,
  );
  fields.addEventListener('change', showChosen);
  return fields;
}

export function chooseProject(name: string): void {
  const option = [...(choice?.options ?? [])].find(({ value }) => value === name);
  if (option) option.selected = true;
}

export function readChosenProject(): string {
  if (!choice || !newName) return '';
  if (choice.value !== NEW_PROJECT) return choice.value;
  const typedName = newName.value.trim();
  const sameName = [...choice.options].find(
    ({ value }) => value.toLowerCase() === typedName.toLowerCase(),
  );
  return sameName?.value ?? typedName;
}
