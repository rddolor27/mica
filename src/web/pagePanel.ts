import type { Requirement, RequirementsPage } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { createElement, findElement } from './dom.ts';

let shownKey = '';

export function showPagePanel(goal: GoalView | undefined): void {
  const key = goal?.page ? `${goal.id}/${goal.pageVersion}/${goal.stage === 'approved'}` : '';
  if (key === shownKey) return;
  shownKey = key;
  const panel = findElement('page-panel');
  panel.hidden = key === '';
  panel.replaceChildren(...(goal?.page ? createPage(goal, goal.page) : []));
}

function createPage(goal: GoalView, page: RequirementsPage): HTMLElement[] {
  const state = goal.stage === 'approved' ? 'Approved' : 'Not approved yet';
  return [
    createElement('p', {
      className: 'quiet',
      textContent: `Version ${goal.pageVersion}. ${state}.`,
    }),
    createElement('h2', { textContent: page.title }),
    ...createSection('Goal', createElement('p', { textContent: page.goal })),
    ...createSection('Who it is for', createElement('p', { textContent: page.audience })),
    ...createSection(
      'It must',
      createElement(
        'ol',
        { className: 'requirements' },
        ...page.requirements.map(createRequirement),
      ),
    ),
    ...createSection(
      'Not included',
      createList(
        page.notIncluded.map(({ text, reason }) => `${text}. ${reason}`),
        'Nothing was left out.',
      ),
    ),
    ...createSection('Still open', createList(page.stillOpen, 'No open questions.')),
  ];
}

function createRequirement(requirement: Requirement): HTMLElement {
  const isAssumed = requirement.basis === 'assumed';
  return createElement(
    'li',
    { data: { basis: requirement.basis } },
    createElement(
      'p',
      { className: 'requirement-text' },
      createElement('span', { className: 'requirement-id', textContent: requirement.id }),
      requirement.text,
    ),
    createElement(
      'p',
      {},
      createElement('strong', { textContent: 'Done when: ' }),
      requirement.doneWhen,
    ),
    createElement(
      'p',
      { className: 'support' },
      createElement('strong', { textContent: isAssumed ? 'Assumed: ' : 'You said: ' }),
      isAssumed ? requirement.support : `\u201c${requirement.support}\u201d`,
    ),
  );
}

function createSection(heading: string, content: HTMLElement): HTMLElement[] {
  return [createElement('h3', { textContent: heading }), content];
}

function createList(items: string[], emptyText: string): HTMLElement {
  if (items.length === 0) return createElement('p', { className: 'quiet', textContent: emptyText });
  return createElement(
    'ul',
    {},
    ...items.map((item) => createElement('li', { textContent: item })),
  );
}
