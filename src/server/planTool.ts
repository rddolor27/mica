import { isOwnAgent, type Superior } from '../shared/agents.ts';
import type { AuthorId, HarnessEvent, Plan, PlanTask, Requirement } from '../shared/events.ts';
import { FEWEST_TASKS_FOR_LEAD } from '../shared/ownAgents.ts';
import type { JsonSchema } from './schema.ts';
import { fail, shortText, succeed, type Tool } from './toolParts.ts';

const NO_SPECIALIST_USED = 'No task is for a specialist that the owner added';

export type PlanAuthor = { id: AuthorId; reportsTo: Superior };

type PlanDraft = Omit<Plan, 'tasks'> & { tasks: Omit<PlanTask, 'id'>[] };

const idList = (description: string): JsonSchema => ({
  type: 'array',
  maxItems: 40,
  description,
  items: { type: 'string', minLength: 1, maxLength: 10 },
});

export const createSavePlan = (authors: PlanAuthor[]): Tool => ({
  name: 'save_plan',
  description:
    'Save the complete plan. This ends your task. The tasks get the ids T1, T2 and so on, in the order of your list. A plan that leaves out a requirement is rejected, and so is a plan with two or more tasks for one team and no task for its lead.',
  inputSchema: {
    type: 'object',
    properties: {
      summary: shortText('How the work goes, in two or three plain sentences.'),
      tasks: {
        type: 'array',
        minItems: 1,
        maxItems: 15,
        description: 'The tasks in the order in which they can start.',
        items: {
          type: 'object',
          properties: {
            title: shortText('What is done, in one short sentence.'),
            worker: {
              type: 'string',
              enum: [...authors.map(({ id }) => id), 'owner', 'newRole'],
              description:
                'Who does it, with the id from the team list. Use newRole when nobody on the team can do it.',
            },
            newRoleName: {
              type: 'string',
              maxLength: 60,
              description: 'The job name for newRole, such as Researcher. Empty for the others.',
            },
            result: shortText('What exists when the task is finished.'),
            doneWhen: shortText('What a person can see or try to know that it is finished.'),
            covers: idList('The ids of the requirements that this task is for, such as R1.'),
            waitsFor: idList('The ids of earlier tasks whose result is needed first, such as T1.'),
          },
          required: ['title', 'worker', 'newRoleName', 'result', 'doneWhen', 'covers', 'waitsFor'],
          additionalProperties: false,
        },
      },
      risks: {
        type: 'array',
        maxItems: 10,
        description: 'What can go wrong, and what the owner can do about it now.',
        items: shortText('One risk.'),
      },
    },
    required: ['summary', 'tasks', 'risks'],
    additionalProperties: false,
  },
  execute(input, { goal, runEvents, record }) {
    const { page, planVersion, openPlanCorrection } = goal;
    if (!page) return fail('There are no requirements to plan from.');
    const draft = input as PlanDraft;
    const plan: Plan = {
      ...draft,
      tasks: draft.tasks.map((task, index) => ({ id: `T${index + 1}`, ...task })),
    };
    const problems = [
      ...plan.tasks.flatMap((task, index) =>
        findTaskProblems(task, plan.tasks.slice(0, index), page.requirements),
      ),
      ...findForgottenRequirements(plan.tasks, page.requirements),
      ...(openPlanCorrection === null ? findTeamProblems(plan.tasks, authors, runEvents) : []),
    ];
    if (problems.length > 0) return fail(`Not saved. ${problems.join(' ')}`);
    record({ type: 'plan.saved', data: { version: planVersion + 1, plan } });
    return succeed('Saved.', { completesRun: true });
  },
});

function findTaskProblems(
  { id, worker, newRoleName, covers, waitsFor }: PlanTask,
  earlierTasks: PlanTask[],
  requirements: Requirement[],
): string[] {
  const unknownRequirement = covers.find(
    (requirementId) => !requirements.some((requirement) => requirement.id === requirementId),
  );
  const lateTask = waitsFor.find((taskId) => !earlierTasks.some((task) => task.id === taskId));
  return [
    unknownRequirement && `${id} is for ${unknownRequirement}, but there is no such requirement.`,
    lateTask &&
      `${id} waits for ${lateTask}, but a task can wait only for tasks that come before it in the list.`,
    worker === 'newRole' && newRoleName.trim() === '' && `${id} needs a newRoleName.`,
  ].filter((problem) => typeof problem === 'string');
}

function findForgottenRequirements(tasks: PlanTask[], requirements: Requirement[]): string[] {
  const coveredIds = new Set(tasks.flatMap(({ covers }) => covers));
  const forgottenIds = requirements.map(({ id }) => id).filter((id) => !coveredIds.has(id));
  return forgottenIds.length > 0 ? [`No task is for ${forgottenIds.join(', ')}.`] : [];
}

function findTeamProblems(
  tasks: PlanTask[],
  authors: PlanAuthor[],
  runEvents: HarnessEvent[],
): string[] {
  const hasLookedAgain = runEvents.some(
    (event) => event.type === 'tool.finished' && event.data.resultText.includes(NO_SPECIALIST_USED),
  );
  return [
    ...findForgottenLeads(tasks, authors),
    ...(hasLookedAgain ? [] : findUnusedOwnAgents(tasks, authors)),
  ];
}

function findUnusedOwnAgents(tasks: PlanTask[], authors: PlanAuthor[]): string[] {
  const ownAgentIds = authors.map(({ id }) => id).filter(isOwnAgent);
  const isAnyUsed = tasks.some(({ worker }) => isOwnAgent(worker));
  return ownAgentIds.length > 0 && !isAnyUsed
    ? [
        `${NO_SPECIALIST_USED}: ${ownAgentIds.join(', ')}. Look again at what each one can do, and give it the tasks that fit. When no task fits any of them, save the same plan again.`,
      ]
    : [];
}

function findForgottenLeads(tasks: PlanTask[], authors: PlanAuthor[]): string[] {
  return authors.flatMap(({ id: leadId }) => {
    const memberIds = authors.filter(({ reportsTo }) => reportsTo === leadId).map(({ id }) => id);
    const teamTaskIds = tasks
      .filter(({ worker }) => memberIds.some((memberId) => memberId === worker))
      .map(({ id }) => id);
    const joinedIds = tasks
      .filter(({ worker }) => worker === leadId)
      .flatMap(({ waitsFor }) => waitsFor);
    const looseIds = teamTaskIds.filter((id) => !joinedIds.includes(id));
    return teamTaskIds.length >= FEWEST_TASKS_FOR_LEAD && looseIds.length > 0
      ? [
          `The agents of ${teamTaskIds.join(', ')} report to ${leadId}. Give ${leadId} a task that waits for ${looseIds.join(', ')} and makes one document out of the work of its team.`,
        ]
      : [];
  });
}
