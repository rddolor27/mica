import { createElement } from '../dom.ts';

export type LimitField = {
  element: HTMLElement;
  readAmountUsd(): number;
  check(): boolean;
  focus(): void;
};

export function createLimitField(id: string, label: string, amountUsd: number): LimitField {
  const problemId = `${id}-problem`;
  const input = createElement('input', {
    type: 'text',
    id,
    inputMode: 'decimal',
    autocomplete: 'off',
    value: String(amountUsd),
  });
  input.setAttribute('aria-describedby', problemId);
  const problem = createElement('p', { id: problemId, className: 'form-problem' });
  input.addEventListener('input', () => showProblem(false));

  return {
    element: createElement(
      'div',
      {},
      createElement('label', { htmlFor: id, textContent: label }),
      createElement('div', { className: 'amount' }, '$', input),
      problem,
    ),
    readAmountUsd,
    check() {
      const isUsable = /^\d+(\.\d+)?$/.test(input.value.trim()) && readAmountUsd() > 0;
      showProblem(!isUsable);
      return isUsable;
    },
    focus: () => input.focus(),
  };

  function readAmountUsd(): number {
    return Number(input.value);
  }

  function showProblem(isWrong: boolean): void {
    input.ariaInvalid = String(isWrong);
    problem.textContent = isWrong ? 'Write a number above 0, for example 2.50.' : '';
  }
}
