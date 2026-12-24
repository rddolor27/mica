import { nameRole } from '../shared/agents.ts';
import type { Plan, PlanTask } from '../shared/events.ts';
import type { GoalView } from '../shared/goalView.ts';
import { createElement } from './dom.ts';
import { createList, createSection } from './pageParts.ts';

export function isPlanApproved({ stage, work }: GoalView): boolean {
  return stage === 'planned' || work !== null;
}

export function createPlanPanel(goal: GoalView, plan: Plan): HTMLElement[] {
  const state = isPlanApproved(goal) ? 'Approved' : 'Not approved yet';
  const newRoles = new Set(
    plan.tasks.filter(({ worker }) => worker === 'newRole').map(({ newRoleName }) => newRoleName),
  );
  return [
    createElement('p', {
      className: 'quiet',
      textContent: `Plan, version ${goal.planVersion}. ${state}.`,
    }),
    createElement('h2', { textContent: 'The plan' }),
    ...createSection('How the work goes', createElement('p', { textContent: plan.summary })),
    ...createSection(
      'Tasks',
      createElement('ol', { className: 'requirements' }, ...plan.tasks.map(createPlanTask)),
    ),
    ...createSection(
      'Not on the team yet',
      createList([...newRoles], 'Nobody is missing for this plan.'),
    ),
    ...createSection('Risks', createList(plan.risks, 'The orchestrator sees no risks.')),
  ];
}

function createPlanTask(task: PlanTask): HTMLElement {
  return createElement(
    'li',
    { data: { worker: task.worker } },
    createElement(
      'p',
      { className: 'requirement-text' },
      createElement('span', { className: 'requirement-id', textContent: task.id }),
      task.title,
    ),
    createFact('Who: ', nameWorker(task)),
    createFact('Result: ', task.result),
    createFact('Done when: ', task.doneWhen),
    createElement('p', { className: 'support', textContent: describeOrder(task) }),
  );
}

function nameWorker({ worker, newRoleName }: PlanTask): string {
  if (worker === 'owner') return 'You';
  return worker === 'newRole' ? `New role: ${newRoleName}` : nameRole(worker);
}

function createFact(label: string, text: string): HTMLElement {
  return createElement('p', {}, createElement('strong', { textContent: label }), text);
}

function describeOrder({ covers, waitsFor }: PlanTask): string {
  const purpose = covers.length > 0 ? `For ${covers.join(', ')}.` : '';
  const order = waitsFor.length > 0 ? `After ${waitsFor.join(', ')}.` : 'Can start at once.';
  return `${purpose} ${order}`.trim();
}
