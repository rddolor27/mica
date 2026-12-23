import type { ConnectionCheck } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { describeCheckCost } from './modelText.ts';
import { requestConnectionCheck } from './settingsRequests.ts';

type Checkable = { id: string; label: string; canBeChecked: boolean };

export function createConnectionRow(
  { id, label, canBeChecked }: Checkable,
  ...details: HTMLElement[]
): HTMLLIElement {
  const result = createElement('p', { className: 'check-result', role: 'status' });
  return createElement(
    'li',
    {},
    createElement(
      'div',
      {},
      createElement('p', { className: 'provider-label', textContent: label }),
      ...details,
      result,
    ),
    canBeChecked && createCheckButton(id, label, result),
  );
}

function createCheckButton(id: string, label: string, result: HTMLElement): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Check connection',
    ariaLabel: `Check connection: ${label}`,
  });
  button.addEventListener('click', async () => {
    if (button.ariaDisabled === 'true') return;
    button.ariaDisabled = 'true';
    result.dataset.outcome = 'waiting';
    result.textContent = 'Checking...';
    const reply = await requestConnectionCheck(id);
    result.dataset.outcome = reply.ok && reply.value.works ? 'works' : 'fails';
    result.textContent = describeCheck(reply);
    button.ariaDisabled = 'false';
  });
  return button;
}

function describeCheck(reply: Reply<ConnectionCheck>): string {
  if (!reply.ok) return reply.message;
  if (!reply.value.works) return `Does not work. ${reply.value.message}`;
  const { modelLabel, durationMs, costUsd } = reply.value;
  const seconds = (durationMs / 1000).toFixed(1);
  return `Works. ${modelLabel} answered in ${seconds} seconds. ${describeCheckCost(costUsd)}`;
}
