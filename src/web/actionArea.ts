import { nameAgent } from '../shared/agents.ts';
import type { Answer, ApprovalSubject, Plan, Question } from '../shared/events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from '../shared/events.ts';
import {
  findOpenApproval,
  findOpenCorrection,
  hasStoppedByItself,
  isAtSpendingLimit,
  readAgentState,
  type GoalView,
} from '../shared/goalView.ts';
import type { TeamMember } from '../shared/teamInfo.ts';
import { findWorkTask, isAuthor, type WorkTask } from '../shared/work.ts';
import {
  answerApproval,
  answerQuestions,
  createGoal,
  deliverOwnerTask,
  leaveTaskOut,
  resumeGoal,
  startPlan,
  startWork,
  stopGoal,
  withdrawCorrection,
} from './commands.ts';
import { createElement, findElement, isInView } from './dom.ts';
import { forgetSentDraft, keepDraft, restoreDraft } from './drafts.ts';
import { createMicrophone, type Microphone } from './microphone/microphone.ts';
import { createProjectFields, readChosenProject } from './projectFields.ts';
import { openDocuments } from './talkTabs.ts';
import { createDocumentChoice, createDoerFields, nameDocument } from './workForms.ts';

const APPROVAL_TEXTS: Record<ApprovalSubject, { question: string; readFirst: string }> = {
  requirements: { question: 'Is this what you meant?', readFirst: 'Read the requirements' },
  plan: { question: 'Do you agree with this plan?', readFirst: 'Read the plan' },
  document: { question: 'Do you accept this document?', readFirst: 'Read the document' },
  result: { question: 'Do you approve the documents?', readFirst: 'Read the documents' },
};

export type ActionAreaParts = {
  members: TeamMember[];
  projectNames: string[];
  openGoal(goalId: string): void;
  showChosenProject(): void;
};

let shownKey = '';
let shownDraftKey = '';
let shownGoalId: string | undefined;
let microphone: Microphone | null = null;

export function showActionArea(
  goal: GoalView | undefined,
  { members, projectNames, openGoal, showChosenProject }: ActionAreaParts,
): void {
  const draftKey = goal ? createDraftKey(goal) : 'new idea';
  const key = goal?.stage === 'planned' ? `${draftKey}/${describeTeam(members)}` : draftKey;
  const container = findElement('action-area');
  if (key !== shownKey) {
    container.dataset.stage = goal?.stage ?? 'newIdea';
    if (!microphone?.keepUnfinishedWords()) microphone?.endListening();
    microphone = null;
    keepDraft(shownDraftKey, container);
    const hadFocus = container.contains(document.activeElement);
    const isReadingTheEnd = isInView(container);
    container.replaceChildren(
      ...(goal
        ? createActions(goal, members)
        : [createNewIdeaForm(projectNames, openGoal, showChosenProject)]),
    );
    restoreDraft(draftKey, container);
    if (hadFocus) container.focus({ preventScroll: true });
    if (isReadingTheEnd || shownGoalId !== goal?.id) container.scrollIntoView({ block: 'end' });
    shownKey = key;
    shownDraftKey = draftKey;
    shownGoalId = goal?.id;
  }
  const status = document.getElementById('work-status');
  const statusText = goal ? describeWork(goal) : '';
  if (status && status.textContent !== statusText) status.textContent = statusText;
}

function createDraftKey(goal: GoalView): string {
  return [
    goal.id,
    goal.stage,
    goal.pendingQuestions?.callId,
    findOpenApproval(goal)?.version,
    goal.waitingTaskId,
    goal.stage === 'paused' && goal.conversation.length,
  ].join('/');
}

function describeTeam(members: TeamMember[]): string {
  return members.map(({ id, mostAtOnce }) => `${id}:${mostAtOnce}`).join();
}

function createActions(goal: GoalView, members: TeamMember[]): HTMLElement[] {
  switch (goal.stage) {
    case 'working':
      return [createWorkingBar(goal)];
    case 'needsAnswers':
      return goal.pendingQuestions
        ? [createQuestionForm(goal, goal.pendingQuestions.callId, goal.pendingQuestions.questions)]
        : [];
    case 'needsApproval':
    case 'needsPlanApproval':
    case 'needsDocumentApproval':
    case 'needsResultApproval':
      return [createApprovalForm(goal)];
    case 'needsOwnerTask':
      return [createOwnerTaskForm(goal, findWorkTask(goal.work ?? [], goal.waitingTaskId))];
    case 'paused':
      return [createPausedBar(goal)];
    case 'approved':
      return [createPlanStarter(goal)];
    case 'planned':
      return goal.plan ? [createWorkStarter(goal, goal.plan, members)] : [];
    case 'finished':
      return [
        createElement('p', {
          className: 'quiet',
          textContent: 'This idea is finished. You approved all documents, and they stay saved here.',
        }),
      ];
  }
}

function createNewIdeaForm(
  projectNames: string[],
  openGoal: (goalId: string) => void,
  showChosenProject: () => void,
): HTMLElement {
  const input = createElement('textarea', {
    id: 'idea',
    rows: 3,
    required: true,
    placeholder: 'For example: I want a page where customers can book a cleaner...',
  });
  return createForm(
    async () => {
      if (input.value.trim() === '') return { ok: false, message: 'Say what you want first.' };
      const project = readChosenProject();
      if (project === '') return { ok: false, message: 'Give the new project a name first.' };
      const reply = await createGoal(input.value, project);
      if (reply.ok) openGoal(reply.value.goalId);
      return reply;
    },
    createElement('label', { htmlFor: 'idea', textContent: 'What do you want?' }),
    createElement('p', {
      className: 'quiet',
      textContent: 'Say it your own way. The business analyst turns it into requirements.',
    }),
    createComposer(
      input,
      createProjectFields(projectNames, showChosenProject),
      createSubmitButton('Send'),
    ),
  );
}

function createWorkingBar(goal: GoalView): HTMLElement {
  return createForm(
    () => stopGoal(goal.id),
    createElement(
      'div',
      { className: 'work-bar' },
      createElement('p', { id: 'work-status', role: 'status' }),
      createSubmitButton('Stop', 'quiet'),
    ),
  );
}

function createQuestionForm(goal: GoalView, callId: string, questions: Question[]): HTMLElement {
  const fields = questions.map(createQuestionField);
  const comment = createElement('textarea', { id: 'comment', rows: 2 });
  return createForm(
    () =>
      answerQuestions(
        goal.id,
        callId,
        fields.map((field) => field.readAnswer()),
        comment.value,
      ),
    createElement('h2', { textContent: 'The analyst needs your answers' }),
    createElement('p', {
      className: 'quiet',
      textContent: 'Never type a password, a key or a card number here.',
    }),
    ...fields.map((field) => field.element),
    createElement('label', {
      htmlFor: 'comment',
      textContent: 'Did it understand something wrong, or forget something?',
    }),
    createComposer(comment),
    createButtonRow(
      createSubmitButton('Send answers'),
      createCommandButton('Stop', () => stopGoal(goal.id)),
    ),
  );
}

function createQuestionField(
  { question, why, suggestions }: Question,
  index: number,
): { element: HTMLElement; readAnswer(): Answer } {
  const name = `question-${index}`;
  const ownAnswer = createElement('input', {
    type: 'text',
    className: 'own-answer',
    placeholder: 'Or type your own answer',
    ariaLabel: `Your own answer: ${question}`,
  });
  const choices = [...suggestions, OWNER_LEAVES_IT_TO_ANALYST].map((suggestion) =>
    createElement('input', { type: 'radio', name, value: suggestion }),
  );
  ownAnswer.addEventListener('input', () => {
    for (const choice of choices) choice.checked = false;
  });
  for (const choice of choices) {
    choice.addEventListener('change', () => {
      ownAnswer.value = '';
    });
  }
  const element = createElement(
    'fieldset',
    {},
    createElement('legend', { textContent: question }),
    createElement('p', { className: 'quiet', textContent: why }),
    createElement(
      'div',
      { className: 'choices' },
      ...choices.map((choice) =>
        createElement('label', { className: 'choice' }, choice, choice.value),
      ),
    ),
    ownAnswer,
  );
  return {
    element,
    readAnswer: () => ({
      question,
      answer: ownAnswer.value.trim() || (choices.find((choice) => choice.checked)?.value ?? ''),
    }),
  };
}

function createApprovalForm(goal: GoalView): HTMLElement {
  const comment = createElement('textarea', { id: 'correction', rows: 3, required: true });
  const approval = findOpenApproval(goal);
  if (!approval) throw new Error('Nothing waits for an approval');
  const { subject, version, planTaskId } = approval;
  const { question, readFirst } = APPROVAL_TEXTS[subject];
  const documentsByTeam = goal.work?.filter(({ doer }) => isAuthor(doer)) ?? [];
  const documentChoice = subject === 'result' ? createDocumentChoice(documentsByTeam) : null;
  const canChange = documentChoice === null || documentsByTeam.length > 0;
  const waitingTask = goal.work?.find(({ task }) => task.id === planTaskId);
  const approve = createCommandButton(
    'Approve',
    () => answerApproval(goal.id, subject, version, true, '', planTaskId),
    {
      input: comment,
      warning:
        'Not approved yet, because you typed a change. Press "Send the change", or empty the box and approve.',
    },
  );
  approve.classList.add('button-main');
  const changeFields = [
    createElement('label', { htmlFor: 'correction', textContent: 'Or say what should change' }),
    ...(documentChoice
      ? [
          createElement('p', {
            className: 'quiet',
            textContent: 'Only the document that you choose changes, one at a time.',
          }),
          documentChoice,
        ]
      : []),
    createComposer(comment, createSubmitButton('Send the change', 'quiet')),
  ];
  return createForm(
    () =>
      answerApproval(
        goal.id,
        subject,
        version,
        false,
        comment.value,
        planTaskId ?? documentChoice?.value,
      ),
    createElement('h2', { textContent: question }),
    waitingTask !== undefined &&
      createElement('p', { textContent: nameDocument(waitingTask) }),
    hasOpenProblems(goal, subject) &&
      createElement('p', {
        className: 'warning',
        textContent: `QA still sees problems. Read them in the ${subject === 'document' ? 'document' : 'conversation'} before you approve.`,
      }),
    createButtonRow(createReadButton(readFirst), approve),
    ...(canChange ? changeFields : []),
  );
}

function hasOpenProblems(goal: GoalView, subject: ApprovalSubject): boolean {
  if (subject === 'document') return true;
  return subject === 'requirements' && (goal.check?.findings.length ?? 0) > 0;
}

function createWorkStarter(goal: GoalView, plan: Plan, members: TeamMember[]): HTMLElement {
  const { elements, readDoers } = createDoerFields(plan, members);
  return createForm(
    () => startWork(goal.id, goal.planVersion, readDoers()),
    createElement('h2', { textContent: 'The plan is approved' }),
    createElement('p', {
      className: 'quiet',
      textContent:
        'The team can carry it out now. Each task ends in a document, QA checks it, and you approve all documents at the end.',
    }),
    ...elements,
    createButtonRow(createSubmitButton('Start the work')),
  );
}

function createOwnerTaskForm(goal: GoalView, { task }: WorkTask): HTMLElement {
  const result = createElement('textarea', { id: 'owner-result', rows: 6, required: true });
  return createForm(
    () => deliverOwnerTask(goal.id, task.id, result.value),
    createElement('h2', { textContent: `${task.id} is your task: ${task.title}` }),
    createElement('p', { className: 'quiet', textContent: `Done when: ${task.doneWhen}` }),
    createElement('label', { htmlFor: 'owner-result', textContent: task.result }),
    createComposer(result),
    createButtonRow(
      createSubmitButton('Give it to the team'),
      createCommandButton('Leave this task out', () => leaveTaskOut(goal.id, task.id), {
        input: result,
        warning:
          'Not left out yet, because you typed a result. Press "Give it to the team", or empty the box and leave the task out.',
      }),
    ),
  );
}

function createReadButton(label: string): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: label,
  });
  button.addEventListener('click', openDocuments);
  return button;
}

function createPlanStarter(goal: GoalView): HTMLElement {
  return createForm(
    () => startPlan(goal.id),
    createElement('h2', { textContent: 'The requirements are approved' }),
    createElement('p', {
      className: 'quiet',
      textContent:
        'The orchestrator can turn them into a plan: which tasks, who does them, and what each one delivers. You approve the plan too.',
    }),
    createButtonRow(createSubmitButton('Make a plan')),
  );
}

function createPausedBar(goal: GoalView): HTMLElement {
  const failedTasks = goal.work?.filter(({ hasFailed }) => hasFailed) ?? [];
  return createForm(
    () => resumeGoal(goal.id),
    createElement(
      'div',
      { className: 'work-bar' },
      createElement('p', { textContent: describePause(goal) }),
      createSubmitButton('Continue'),
    ),
    findOpenCorrection(goal) !== null &&
      createButtonRow(
        createCommandButton('Go back without your last change', () => withdrawCorrection(goal.id)),
      ),
    failedTasks.length > 0 &&
      createButtonRow(
        ...failedTasks.map(({ task }) =>
          createCommandButton(`Leave out ${task.id}`, () => leaveTaskOut(goal.id, task.id)),
        ),
      ),
  );
}

function describePause(goal: GoalView): string {
  if (isAtSpendingLimit(goal)) {
    return 'The work stopped at a spending limit. What was finished is saved.';
  }
  return hasStoppedByItself(goal)
    ? 'The work stopped because of a problem. What was finished is saved. Press Continue to try again. If it stops again, choose another model in Settings.'
    : 'The work is paused. What was finished is saved.';
}

function createComposer(input: HTMLTextAreaElement, ...tools: HTMLElement[]): HTMLElement {
  microphone = createMicrophone(input);
  return createElement('div', { className: 'composer' }, input, microphone.element, ...tools);
}

type TypedText = { input: HTMLTextAreaElement; warning: string };

function createCommandButton(
  label: string,
  command: () => Promise<CommandReply>,
  typedText?: TypedText,
): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: label,
  });
  button.addEventListener('click', () => {
    if (!button.form || (typedText && warnAboutTypedText(button.form, typedText))) return;
    runCommand(button.form, command);
  });
  return button;
}

function warnAboutTypedText(form: HTMLFormElement, { input, warning }: TypedText): boolean {
  if (microphone?.keepUnfinishedWords()) return true;
  if (input.value.trim() === '') return false;
  showFormProblem(form, warning);
  return true;
}

type CommandReply = { ok: true } | { ok: false; message: string };

function createForm(
  submit: () => Promise<CommandReply>,
  ...children: (HTMLElement | false)[]
): HTMLFormElement {
  const form = createElement(
    'form',
    {},
    ...children,
    createElement('p', { className: 'form-problem', role: 'alert' }),
  );
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (microphone?.keepUnfinishedWords()) return;
    runCommand(form, submit);
  });
  return form;
}

async function runCommand(
  form: HTMLFormElement,
  command: () => Promise<CommandReply>,
): Promise<void> {
  const draftKey = shownDraftKey;
  microphone?.endListening();
  showFormProblem(form, '');
  const buttons = [...form.querySelectorAll('button')];
  findElement('action-area').focus({ preventScroll: true });
  for (const button of buttons) button.disabled = true;
  const reply = await command();
  if (reply.ok) return forgetSentDraft(draftKey, form);
  for (const button of buttons) button.disabled = false;
  showFormProblem(form, reply.message);
}

function showFormProblem(form: HTMLFormElement, message: string): void {
  const problem = form.querySelector('.form-problem');
  if (!problem) return;
  problem.textContent = message;
  problem.scrollIntoView({ block: 'nearest' });
}

function createSubmitButton(label: string, look: 'main' | 'quiet' = 'main'): HTMLButtonElement {
  return createElement('button', {
    type: 'submit',
    className: look === 'main' ? 'button button-main' : 'button',
    textContent: label,
  });
}

function createButtonRow(...buttons: HTMLButtonElement[]): HTMLElement {
  return createElement('div', { className: 'button-row' }, ...buttons);
}

function describeWork(goal: GoalView): string {
  if (goal.openRuns.length === 0) return 'Passing the work on';
  return goal.openRuns
    .map(({ agentId }) => `${nameAgent(agentId)}: ${readAgentState(goal, agentId).detail}`)
    .join(' \u00b7 ');
}
