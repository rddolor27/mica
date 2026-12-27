import { createElement } from '../dom.ts';

export function createChoice<T extends { label: string }>(
  name: string,
  choose: (option: T) => void,
) {
  const element = createElement('div', {
    className: 'usage-choice',
    role: 'group',
    ariaLabel: name,
  });
  let options: T[] = [];
  let buttons: HTMLButtonElement[] = [];
  return { element, show };

  function show(newOptions: T[], pressed: T | null): void {
    const hasSameLabels =
      newOptions.length === options.length &&
      newOptions.every(({ label }, index) => label === options[index]?.label);
    options = newOptions;
    if (hasSameLabels) return press(pressed);
    const hadFocus = element.contains(document.activeElement);
    buttons = options.map(createOptionButton);
    element.replaceChildren(...buttons);
    press(pressed);
    if (hadFocus) buttons.find(({ ariaPressed }) => ariaPressed === 'true')?.focus();
  }

  function createOptionButton({ label }: T, index: number): HTMLButtonElement {
    const button = createElement('button', { type: 'button', textContent: label });
    button.addEventListener('click', () => {
      const option = options[index];
      if (!option) return;
      press(option);
      choose(option);
    });
    return button;
  }

  function press(pressed: T | null): void {
    for (const button of buttons) {
      button.ariaPressed = String(button.textContent === pressed?.label);
    }
  }
}
