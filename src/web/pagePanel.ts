import type {
  Requirement,
  RequirementContent,
  RequirementsPage,
  WebFinding,
} from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { splitAtSources } from '../shared/webSources.ts';
import { createElement, createWebLink, findElement } from './dom.ts';
import { createList, createSection } from './pageParts.ts';
import { createPlanPanel, isPlanApproved } from './planPanel.ts';
import { createWorkPanel, type WorkPanel } from './workPanel.ts';

const BASIS_LABELS: Record<RequirementContent['basis'], string> = {
  ownerSaid: 'You said: ',
  inFile: 'In your file ',
  foundOnline: 'Found online: ',
  assumed: 'Assumed: ',
};

let shownKey = '';
let workPanel: WorkPanel | null = null;

export function showPagePanel(goal: GoalView | undefined): void {
  const key = goal?.page
    ? [
        goal.id,
        goal.pageVersion,
        goal.isPageApproved,
        goal.planVersion,
        isPlanApproved(goal),
        goal.work !== null,
      ].join('/')
    : '';
  if (key !== shownKey) rebuildPanel(goal, key);
  if (goal?.work) workPanel?.showWork(goal, goal.work);
}

function rebuildPanel(goal: GoalView | undefined, key: string): void {
  shownKey = key;
  workPanel = goal?.work ? createWorkPanel() : null;
  const panel = findElement('page-panel');
  panel.hidden = key === '';
  panel.replaceChildren(
    ...(workPanel ? [workPanel.element] : []),
    ...(goal?.plan ? [createPart(createPlanPanel(goal, goal.plan))] : []),
    ...(goal?.page ? [createPart(createPage(goal, goal.page))] : []),
  );
}

function createPart(content: HTMLElement[]): HTMLElement {
  return createElement('section', { className: 'panel-part' }, ...content);
}

function createPage(goal: GoalView, page: RequirementsPage): HTMLElement[] {
  const state = goal.isPageApproved ? 'Approved' : 'Not approved yet';
  return [
    createElement('p', {
      className: 'quiet',
      textContent: `Requirements, version ${goal.pageVersion}. ${state}.`,
    }),
    createElement('h2', { textContent: page.title }),
    ...createSection('Goal', createElement('p', { textContent: page.goal })),
    ...createSection('Who it is for', createElement('p', { textContent: page.audience })),
    ...createSection(
      'It must',
      createElement(
        'ol',
        { className: 'requirements' },
        ...page.requirements.map((requirement) =>
          createRequirement(requirement, goal.webFindings),
        ),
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

function createRequirement(requirement: Requirement, findings: WebFinding[]): HTMLElement {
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
      createElement('strong', { textContent: BASIS_LABELS[requirement.basis] }),
      ...createSupport(requirement, findings),
    ),
  );
}

function createSupport(
  { basis, support }: Requirement,
  findings: WebFinding[],
): (HTMLElement | string)[] {
  switch (basis) {
    case 'ownerSaid':
      return [`\u201c${support}\u201d`];
    case 'foundOnline':
      return splitAtSources(support, findings).map(({ kind, text }) =>
        kind === 'knownSource' ? createWebLink(text, text) : text,
      );
    case 'inFile':
    case 'assumed':
      return [support];
  }
}
