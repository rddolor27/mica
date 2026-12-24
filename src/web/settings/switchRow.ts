import { createElement } from '../dom.ts';

export function createSwitchRow(
  label: string,
  hint: string,
  isOn: boolean,
): { element: HTMLElement; input: HTMLInputElement } {
  const input = createElement('input', {
    type: 'checkbox',
    role: 'switch',
    className: 'switch',
    checked: isOn,
  });
  const element = createElement(
    'label',
    { className: 'switch-row' },
    createElement(
      'span',
      {},
      label,
      createElement('span', { className: 'quiet', textContent: hint }),
    ),
    input,
  );
  return { element, input };
}
