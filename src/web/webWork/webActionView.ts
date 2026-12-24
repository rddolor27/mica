import type { WebAction } from '../../shared/events.ts';
import { readWebsite } from '../../shared/webAddress.ts';
import { countOf, createElement } from '../dom.ts';

export function askAboutWebAction(action: WebAction): string {
  switch (action.kind) {
    case 'openSite':
      return `May the agent open ${readWebsite(action.address)}?`;
    case 'press':
      return `May the agent press "${action.label}"?`;
    case 'fillIn':
      return `May the agent fill in ${countOf(action.fields.length, 'field')}?`;
  }
}

export function createWebActionView(action: WebAction): HTMLElement[] {
  switch (action.kind) {
    case 'openSite':
      return [
        createAddress(action.address),
        createElement('p', { textContent: action.reason }),
        createHint(
          action.isOnThisComputer
            ? 'This page is on this computer, not on the internet. A yes counts for all its pages in this work.'
            : 'A yes counts for all pages of this website in this work. The agent still asks before it presses a button or fills in a form.',
        ),
      ];
    case 'press':
      return [
        createAddress(action.page),
        createElement('p', { textContent: action.reason }),
        createHint(
          action.sendsTo === ''
            ? 'A button can send what is typed on the page, or order something.'
            : `This sends what is typed on the page to another website: ${action.sendsTo}.`,
        ),
      ];
    case 'fillIn':
      return [
        createAddress(action.page),
        createElement(
          'dl',
          { className: 'filled-fields' },
          ...action.fields.flatMap(({ label, text }) => [
            createElement('dt', { textContent: label }),
            createElement('dd', { textContent: text === '' ? '(empty)' : text }),
          ]),
        ),
        createElement('p', { textContent: action.reason }),
        createHint('The agent asks again before it presses the button that sends the form.'),
      ];
  }
}

export function describeAllowedWebAction(action: WebAction): string {
  switch (action.kind) {
    case 'openSite':
      return `Allowed the website ${readWebsite(action.address)}.`;
    case 'press':
      return `Allowed to press "${action.label}" on ${readWebsite(action.page)}.`;
    case 'fillIn': {
      const labels = action.fields.map(({ label }) => label).join(', ');
      return `Allowed to fill in on ${readWebsite(action.page)}: ${labels}.`;
    }
  }
}

function createAddress(address: string): HTMLElement {
  return createElement('pre', { className: 'code-box', textContent: address });
}

function createHint(text: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent: text });
}
