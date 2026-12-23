import type { ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { createConnectionRow } from './connectionRow.ts';
import { describeReadiness } from './modelText.ts';

export function createProviderList(providers: ProviderInfo[]): HTMLElement {
  return createElement('ul', { className: 'provider-list' }, ...providers.map(createProviderRow));
}

function createProviderRow(provider: ProviderInfo): HTMLElement {
  return createConnectionRow(
    { ...provider, canBeChecked: true },
    createElement('p', { className: 'provider-state', textContent: describeReadiness(provider) }),
  );
}
