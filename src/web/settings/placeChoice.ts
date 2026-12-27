import { createElement } from '../dom.ts';

const EVERY_PROJECT = '';

export type PlaceChoice = {
  element: HTMLElement;
  readProject(): string | undefined;
  describe(): string;
  focus(): void;
};

export function createPlaceChoice(
  id: string,
  question: string,
  chosenProject: string | undefined,
  projectNames: string[],
): PlaceChoice {
  const names = new Set([...projectNames, ...(chosenProject ? [chosenProject] : [])]);
  const select = createElement(
    'select',
    { id },
    createElement('option', { value: EVERY_PROJECT, textContent: describePlace(EVERY_PROJECT) }),
    ...[...names].map((name) =>
      createElement('option', {
        value: name,
        textContent: describePlace(name),
        selected: name === chosenProject,
      }),
    ),
  );
  return {
    element: createElement(
      'div',
      {},
      createElement('label', { htmlFor: id, textContent: question }),
      select,
    ),
    readProject: () => select.value || undefined,
    describe: () => describePlace(select.value),
    focus: () => select.focus(),
  };
}

function describePlace(project: string): string {
  return project === EVERY_PROJECT ? 'In every project' : `Only in ${project}`;
}
