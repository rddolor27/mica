import type { ConnectionCheck, ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { describeCheckCost, describeReadiness } from './modelText.ts';
import type { Reply } from '../requests.ts';
import { requestConnectionCheck } from './settingsRequests.ts';

export function createProviderList(providers: ProviderInfo[]): HTMLElement {
  return createElement('ul', { className: 'provider-list' }, ...providers.map(createProviderRow));
}

function createProviderRow(provider: ProviderInfo): HTMLElement {
  const result = createElement('p', { className: 'check-result', role: 'status' });
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Check connection',
    ariaLabel: `Check connection: ${provider.label}`,
  });
  button.addEventListener('click', async () => {
    if (button.ariaDisabled === 'true') return;
    button.ariaDisabled = 'true';
    result.dataset.outcome = 'waiting';
    result.textContent = 'Checking...';
    const reply = await requestConnectionCheck(provider.id);
    result.dataset.outcome = reply.ok && reply.value.works ? 'works' : 'fails';
    result.textContent = describeCheck(reply);
    button.ariaDisabled = 'false';
  });
  return createElement(
    'li',
    {},
    createElement(
      'div',
      {},
      createElement('p', { className: 'provider-label', textContent: provider.label }),
      createElement('p', { className: 'provider-state', textContent: describeReadiness(provider) }),
      result,
    ),
    button,
  );
}

function describeCheck(reply: Reply<ConnectionCheck>): string {
  if (!reply.ok) return reply.message;
  if (!reply.value.works) return `Does not work. ${reply.value.message}`;
  const { modelLabel, durationMs, costUsd } = reply.value;
  const seconds = (durationMs / 1000).toFixed(1);
  return `Works. ${modelLabel} answered in ${seconds} seconds. ${describeCheckCost(costUsd)}`;
}
