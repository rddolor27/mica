import { createElement } from '../dom.ts';

export type TextField = {
  element: HTMLElement;
  readText(): string;
  clear(): void;
  showProblem(problem: string | null): void;
  check(): boolean;
  focus(): void;
};

export function createTextField(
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
    clear() {
      input.value = '';
    },
    showProblem,
    check: () => input.ariaInvalid !== 'true',
    focus: () => input.focus(),
  };

  function showProblem(problem: string | null): void {
    input.ariaInvalid = String(problem !== null);
    problemText.textContent = problem ?? '';
  }
}
