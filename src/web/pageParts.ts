import type { Finding } from '../shared/events.ts';
import { createElement } from './dom.ts';

export function createSection(heading: string, content: HTMLElement): HTMLElement[] {
  return [createElement('h3', { textContent: heading }), content];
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
