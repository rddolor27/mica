import type { FilledField, Finding } from '../shared/events.ts';
import { copyText, createElement } from './dom.ts';

const COPIED_NOTICE_MS = 2_000;

export function createSection(heading: string, content: HTMLElement): HTMLElement[] {
  return [createElement('h3', { textContent: heading }), content];
}

export function createCopyButton(text: string): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Copy',
  });
  button.addEventListener('click', async () => {
    button.textContent = await copyText(text);
    setTimeout(() => {
      button.textContent = 'Copy';
    }, COPIED_NOTICE_MS);
  });
  return button;
}

export function createFilledFields(fields: FilledField[]): HTMLElement {
  return createElement(
    'dl',
    { className: 'filled-fields' },
    ...fields.flatMap(({ label, text }) => [
      createElement('dt', { textContent: label }),
      createElement('dd', { textContent: text === '' ? '(empty)' : text }),
    ]),
  );
}

export function createFindingList(findings: Finding[]): HTMLElement {
  return createElement(
    'ul',
    {},
    ...findings.map(({ where, problem }) =>
      createElement('li', {}, createElement('strong', { textContent: `${where}: ` }), problem),
    ),
  );
}

export function createList(items: string[], emptyText: string): HTMLElement {
  if (items.length === 0) return createElement('p', { className: 'quiet', textContent: emptyText });
  return createElement(
    'ul',
    {},
    ...items.map((item) => createElement('li', { textContent: item })),
  );
}
