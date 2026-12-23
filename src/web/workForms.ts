import { type AgentCounts, describeAgentCounts } from '../shared/agents.ts';
import type { Plan, PlanTask, TaskDoer } from '../shared/events.ts';
import { countAgentsNeeded, type WorkTask } from '../shared/work.ts';
import { createElement } from './dom.ts';

const DOER_CHOICES: { doer: TaskDoer; label: string }[] = [
  { doer: 'writer', label: 'The Writer' },
  { doer: 'owner', label: 'I do it myself' },
  { doer: 'nobody', label: 'Leave it out' },
];

export type DoerFields = {
  elements: HTMLElement[];
  readDoers(): Record<string, TaskDoer>;
};

export function createDoerFields(plan: Plan, mostAtOnce: AgentCounts): DoerFields {
  const fields = plan.tasks.filter((task) => !findPlannedDoer(task)).map(createDoerField);
  const teamSize = createElement('p', { role: 'status' });
  const readDoers = () => {
    const doers: Record<string, TaskDoer> = {};
    for (const task of plan.tasks) {
      const doer =
        findPlannedDoer(task) ?? fields.find(({ taskId }) => taskId === task.id)?.readDoer();
      if (doer) doers[task.id] = doer;
    }
    return doers;
  };
  const showTeamSize = () => {
    const agentCounts = countAgentsNeeded(plan, readDoers(), mostAtOnce);
    teamSize.textContent = `${describeAgentCounts(agentCounts)} will join. The number depends on how many tasks can be done side by side.`;
  };
  for (const { element } of fields) element.addEventListener('change', showTeamSize);
  showTeamSize();
  return { elements: [...fields.map(({ element }) => element), teamSize], readDoers };
}

export function createDocumentChoice(work: WorkTask[]): HTMLSelectElement {
  return createElement(
    'select',
    { id: 'corrected-task', required: true, ariaLabel: 'Document to change' },
    createElement('option', { value: '', textContent: 'Choose a document' }),
    ...work.map((workTask) =>
      createElement('option', {
        value: workTask.task.id,
        textContent: nameDocument(workTask),
      }),
    ),
  );
}

export function nameDocument({ task, document }: WorkTask): string {
  return `${task.id}: ${document?.title ?? task.title}`;
}

function findPlannedDoer({ worker }: PlanTask): TaskDoer | null {
  return worker === 'writer' || worker === 'owner' ? worker : null;
}

function createDoerField(task: PlanTask): {
  taskId: string;
  element: HTMLElement;
  readDoer(): TaskDoer | null;
} {
  const choices = DOER_CHOICES.map(({ doer, label }) => ({
    doer,
    label,
    input: createElement('input', {
      type: 'radio',
      name: `doer-${task.id}`,
      value: doer,
      required: true,
    }),
  }));
  const element = createElement(
    'fieldset',
    {},
    createElement('legend', { textContent: `Who does ${task.id}?` }),
    createElement('p', { textContent: task.title }),
    createElement('p', { className: 'quiet', textContent: describeMissingWorker(task) }),
    createElement(
      'div',
      { className: 'choices' },
      ...choices.map(({ input, label }) =>
        createElement('label', { className: 'choice' }, input, label),
      ),
    ),
  );
  return {
    taskId: task.id,
    element,
    readDoer: () => choices.find(({ input }) => input.checked)?.doer ?? null,
  };
}

function describeMissingWorker({ worker, newRoleName }: PlanTask): string {
  return worker === 'newRole'
    ? `The plan wants a new role here: ${newRoleName}. The team does not have it.`
    : 'The agent in the plan does not write documents.';
}
