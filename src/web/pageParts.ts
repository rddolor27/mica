import { createElement } from './dom.ts';

export function createSection(heading: string, content: HTMLElement): HTMLElement[] {
  return [createElement('h3', { textContent: heading }), content];
}

export function createList(items: string[], emptyText: string): HTMLElement {
  if (items.length === 0) return createElement('p', { className: 'quiet', textContent: emptyText });
  return createElement(
    'ul',
    {},
    ...items.map((item) => createElement('li', { textContent: item })),
  );
}
