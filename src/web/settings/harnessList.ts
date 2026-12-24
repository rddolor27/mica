import type { HarnessInfo, HarnessState } from '../../shared/harnesses.ts';
import { createElement } from '../dom.ts';
import { type ConnectionState, createConnectionRow, createSteps } from './connectionRow.ts';

const STATES: Record<HarnessState, ConnectionState> = {
  ready: { look: 'ready', label: 'Ready' },
  notSignedIn: { look: 'waiting', label: 'Not signed in' },
  paidPerUse: { look: 'waiting', label: 'Other account' },
  signInUnknown: { look: 'waiting', label: 'No answer' },
  notInstalled: { look: 'off', label: 'Not installed' },
};

export function createHarnessList(harnesses: HarnessInfo[]): HTMLElement {
  return createElement(
    'ul',
    { className: 'connection-list' },
    ...harnesses.map(createHarnessRow),
  );
}

function createHarnessRow(harness: HarnessInfo): HTMLElement {
  const { id, label, logoAddress, state, stateText, strength, websiteUrl } = harness;
  return createConnectionRow(
    { id, label, logoAddress, canBeChecked: state === 'ready' },
    STATES[state],
    createElement('p', { textContent: strength }),
    state === 'ready'
      ? createElement('p', { className: 'quiet', textContent: stateText })
      : createSteps('How to set it up', { label, steps: stateText, websiteUrl }),
  );
}
