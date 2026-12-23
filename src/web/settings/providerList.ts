import type { ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { createConnectionRow } from './connectionRow.ts';
import { describeReadiness } from './modelText.ts';

export function createProviderList(providers: ProviderInfo[]): HTMLElement {
  return createElement('ul', { className: 'connection-list' }, ...providers.map(createProviderRow));
}

function createProviderRow(provider: ProviderInfo): HTMLElement {
  return createConnectionRow(
    { ...provider, canBeChecked: true },
    provider.setupProblem === null
      ? { look: 'ready', label: 'Ready' }
      : { look: 'off', label: 'Not set up' },
    createElement('p', { className: 'quiet', textContent: describeReadiness(provider) }),
  );
}
