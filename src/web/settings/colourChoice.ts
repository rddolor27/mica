import { MAIN_COLOURS, type MainColour, type MainColourId } from '../../shared/mainColours.ts';
import { createElement } from '../dom.ts';

export function createColourChoice(chosenId: MainColourId): {
  element: HTMLElement;
  readColourId(): MainColourId;
} {
  const options = MAIN_COLOURS.map((colour) => createOption(colour, colour.id === chosenId));
  return {
    element: createElement(
      'div',
      { className: 'choices', role: 'radiogroup', ariaLabel: 'Main colour' },
      ...options.map(({ element }) => element),
    ),
    readColourId: () => options.find(({ input }) => input.checked)?.id ?? chosenId,
  };
}

function createOption({ id, label, hex }: MainColour, isChosen: boolean) {
  const input = createElement('input', {
    type: 'radio',
    name: 'main-colour',
    value: id,
    checked: isChosen,
  });
  const sample = createElement('span', { className: 'colour-sample', ariaHidden: 'true' });
  sample.style.background = hex;
  return { id, input, element: createElement('label', { className: 'choice' }, input, sample, label) };
}
