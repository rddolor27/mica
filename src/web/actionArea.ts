import { canBeFree } from '../shared/apps.ts';
import { describeAction } from '../shared/askedActions.ts';
import type { Answer, ApprovalSubject, AskedAction, Plan, Question } from '../shared/events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from '../shared/events.ts';
import {
  findOpenApproval,
  findOpenCorrection,
  hasStoppedByItself,
  isAtSpendingLimit,
  nameWorker,
  readAgentState,
  type GoalView,
  type WorkSection,
} from '../shared/goalView.ts';
import type { TeamMember } from '../shared/teamInfo.ts';
import { findWorkTask, isAuthor, type WorkTask } from '../shared/work.ts';
import { askAboutApp, createAppActionView } from './apps/appActionView.ts';
import {
  answerApproval,
  answerPermission,
  answerQuestions,
  chooseModel,
  createGoal,
  deliverOwnerTask,
  leaveTaskOut,
  resumeGoal,
  sendMessage,
  startFolderWork,
  startPlan,
  startWebWork,
  startWork,
  stopGoal,
  withdrawCorrection,
} from './commands.ts';
import { createElement, findElement, isInView } from './dom.ts';
import { forgetSentDraft, keepDraft, restoreDraft } from './drafts.ts';
import { createFileTray, type FileTray } from './files/fileTray.ts';
import { createActionView } from './folderWork/actionView.ts';
import { createMicrophone, type Microphone } from './microphone/microphone.ts';
import { createModelField, describeMissingModel } from './modelField.ts';
import { createProjectFields, readChosenProject } from './projectFields.ts';
import type { Reply } from './requests.ts';
import { KEY_HELP, sendOnEnter } from './sendOnEnter.ts';
import { createFolderField, createPlaceChoice, readChosenPlace } from './sessionFields.ts';
import { createSkillMenu } from './skills/skillMenu.ts';
import { openDocuments } from './talkTabs.ts';
import { askAboutWebAction, createWebActionView } from './webWork/webActionView.ts';
import { createDocumentChoice, createDoerFields, nameDocument } from './workForms.ts';

const APPROVAL_TEXTS: Record<ApprovalSubject, { question: string; readFirst: string }> = {
  requirements: { question: 'Is this what you meant?', readFirst: 'Read the requirements' },
  plan: { question: 'Do you agree with this plan?', readFirst: 'Read the plan' },
  document: { question: 'Do you accept this document?', readFirst: 'Read the document' },
  result: { question: 'Do you approve the documents?', readFirst: 'Read the documents' },
};

export type ActionAreaParts = {
  workSection: WorkSection;
  lastSessionModelId: string | null;
  members: TeamMember[];
  projectNames: string[];
  knownFolders: string[];
  findChat(chatId: string): GoalView | undefined;
  openGoal(goalId: string): void;
  showChosenProject(): void;
};

let shownKey = '';
let shownDraftKey = '';
let shownGoal: GoalView | undefined;
let microphone: Microphone | null = null;
let ideaFiles: FileTray | null = null;
let newSessionModelId: string | null = null;
const sessionModel = createModelField(chooseSessionModel);

export function showActionArea(
  goal: GoalView | undefined,
  parts: ActionAreaParts,
): void {
  const { members, workSection } = parts;
  const draftKey = goal ? createDraftKey(goal) : `new in ${workSection}`;
  const key = goal?.stage === 'planned' ? `${draftKey}/${describeTeam(members)}` : draftKey;
  const container = findElement('action-area');
  container.hidden = false;
  ideaFiles?.refreshChat(parts.findChat);
  const isOtherGoal = shownGoal?.id !== goal?.id;
  shownGoal = goal;
  if (key !== shownKey) {
    container.dataset.stage = goal?.stage ?? 'newIdea';
    stopListening();
    microphone = null;
    keepDraft(shownDraftKey, container);
    const hadFocus = container.contains(document.activeElement);
    const isReadingTheEnd = isInView(container);
    container.replaceChildren(
      ...(goal ? createActions(goal, members) : [createStartForm(parts)]),
    );
    restoreDraft(draftKey, container);
    if (hadFocus) {
      const messageField = container.querySelector<HTMLElement>('#message');
      (messageField ?? container).focus({ preventScroll: true });
    }
    if (isReadingTheEnd || isOtherGoal) container.scrollIntoView({ block: 'end' });
    shownKey = key;
    shownDraftKey = draftKey;
  }
  sessionModel.show(
    goal ? (goal.soloWork?.modelId ?? null) : (newSessionModelId ?? parts.lastSessionModelId),
    false,
  );
  const status = document.getElementById('work-status');
  const statusText = goal ? describeWork(goal) : '';
  if (status && status.textContent !== statusText) status.textContent = statusText;
}

export function giveChatToTeam(chat: GoalView): void {
  ideaFiles?.attachChat(chat);
}

export function hideActionArea(): void {
  stopListening();
  findElement('action-area').hidden = true;
}

function stopListening(): void {
  if (!microphone?.keepUnfinishedWords()) microphone?.endListening();
}

function createDraftKey(goal: GoalView): string {
  return [
    goal.id,
    goal.stage,
    goal.pendingQuestions?.callId,
    goal.soloWork?.openRequest?.callId,
    findOpenApproval(goal)?.version,
    goal.waitingTaskId,
    (goal.stage === 'paused' || goal.stage === 'answered') &&
      goal.conversation.filter(({ kind }) => kind !== 'changeUndone').length,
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
    case 'needsPermission':
      return goal.soloWork?.openRequest
        ? [createPermissionForm(goal, goal.soloWork.openRequest)]
        : [];
    case 'answered':
      return [createMessageForm(goal)];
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

function createStartForm(parts: ActionAreaParts): HTMLElement {
  return parts.workSection === 'session' ? createSessionForm(parts) : createNewIdeaForm(parts);
}

function createSessionForm({ knownFolders, openGoal }: ActionAreaParts): HTMLElement {
  const input = createElement('textarea', {
    id: 'session-text',
    rows: 3,
    placeholder: `For example: Make a list of all prices. ${KEY_HELP}`,
  });
  const form = createForm(
    async () => {
      const text = input.value;
      const modelId = sessionModel.readModelId();
      if (text.trim() === '') return { ok: false, message: 'Say what you want first.' };
      if (modelId === '') return { ok: false, message: describeMissingModel() };
      const place = readChosenPlace(form);
      const reply =
        place.kind === 'folder'
          ? await startFolderWork(text, place.folder, modelId)
          : await startWebWork(text, modelId);
      if (!reply.ok) return reply;
      newSessionModelId = null;
      openGoal(reply.value.goalId);
      return reply;
    },
    createElement('label', {
      htmlFor: 'session-text',
      textContent: 'What should the agent do?',
    }),
    createPlaceChoice(),
    createComposer(
      input,
      ...createSkillTools(input, () => {
        const place = readChosenPlace(form);
        return place.kind === 'folder' ? place.folder : '';
      }),
      createFolderField(knownFolders, (message) => showFormProblem(form, message)),
      sessionModel.element,
      createSubmitButton('Send'),
    ),
  );
  submitOnEnter(input);
  return form;
}

function submitOnEnter(input: HTMLTextAreaElement): void {
  sendOnEnter(input, () => {
    const canSend = input.form?.querySelector<HTMLButtonElement>('[type="submit"]')?.disabled === false;
    if (canSend && input.value.trim() !== '') input.form?.requestSubmit();
  });
}

async function chooseSessionModel(modelId: string): Promise<void> {
  const session = shownGoal;
  const form = sessionModel.element.closest('form');
  if (!session || !form) {
    newSessionModelId = modelId;
    return;
  }
  const sendButton = form.querySelector<HTMLButtonElement>('[type="submit"]');
  if (sendButton) sendButton.disabled = true;
  showFormProblem(form, '');
  const reply = await chooseModel(session.id, modelId);
  if (sendButton) sendButton.disabled = false;
  if (reply.ok) return;
  showFormProblem(form, reply.message);
  sessionModel.show(session.soloWork?.modelId ?? null, false);
}

function createNewIdeaForm({
  projectNames,
  openGoal,
  showChosenProject,
}: ActionAreaParts): HTMLElement {
  const input = createElement('textarea', {
    id: 'idea',
    rows: 3,
  });
  ideaFiles ??= createFileTray(showIdeaProblem, showIdeaHint);
  const fileTray = ideaFiles;
  fileTray.button.disabled = false;
  const form = createForm(
    async () => {
      if (input.value.trim() === '' && !fileTray.hasChat()) {
        return { ok: false, message: 'Say what you want first.' };
      }
      const reply = await startTeamWork(input.value, fileTray);
      if (reply.ok) openGoal(reply.value.goalId);
      return reply;
    },
    createElement('label', { htmlFor: 'idea', textContent: 'What do you want?' }),
    createElement('p', {
      className: 'quiet start-note',
      textContent:
        'Say it your own way. The main agent plans the work and gives it to the team.',
    }),
    createComposer(
      input,
      fileTray.list,
      fileTray.button,
      createProjectFields(projectNames, showChosenProject),
      createSubmitButton('Send'),
    ),
  );
  form.addEventListener('change', showIdeaHint);
  showIdeaHint();
  return form;
}

function showIdeaHint(): void {
  const form = ideaFiles?.button.form;
  const input = form?.querySelector<HTMLTextAreaElement>('#idea');
  if (!form || !input) return;
  input.placeholder = ideaFiles?.hasChat()
    ? 'Press Send, or first say what the team should make of the chat.'
    : 'For example: I want a page where customers can book a cleaner...';
}

function showIdeaProblem(message: string): void {
  const form = ideaFiles?.button.form;
  if (form) showFormProblem(form, message);
}

async function startTeamWork(
  text: string,
  fileTray: FileTray,
): Promise<Reply<{ goalId: string }>> {
  const project = readChosenProject();
  if (project === '') return { ok: false, message: 'Give the new project a name first.' };
  const fileProblem = fileTray.findSendProblem(text);
  if (fileProblem !== null) return { ok: false, message: fileProblem };
  const { fileIds, chatId, putBack } = fileTray.takeFiles();
  const reply = await createGoal(text, project, fileIds, chatId);
  if (!reply.ok) putBack();
  return reply;
}

function createPermissionForm(
  goal: GoalView,
  { callId, action }: { callId: string; action: AskedAction },
): HTMLElement {
  const comment = createElement('textarea', { id: 'refusal', rows: 2 });
  const answer = (allowed: boolean, covers = {}) =>
    answerPermission(goal.id, callId, allowed, comment.value, covers);
  const typedText = {
    input: comment,
    warning: 'Not allowed yet, because you typed something. Press "No", or empty the box first.',
  };
  const allow = createCommandButton('Allow', () => answer(true), typedText);
  allow.classList.add('button-main');
  return createForm(
    () => answer(false),
    ...createPermissionQuestion(action),
    createButtonRow(
      allow,
      ...(action.kind === 'changeFile'
        ? [
            createCommandButton(
              'Allow all file changes here',
              () => answer(true, { fileChanges: true }),
              typedText,
            ),
          ]
        : []),
      ...(action.kind === 'useApp' && canBeFree(action)
        ? [
            createCommandButton(
              'Allow this tool here',
              () => answer(true, { appTool: true }),
              typedText,
            ),
          ]
        : []),
      createCommandButton('Stop', () => stopGoal(goal.id)),
    ),
    createElement('label', { htmlFor: 'refusal', textContent: 'Or say no, and what to do instead' }),
    createComposer(comment, createSubmitButton('No', 'quiet')),
  );
}

function createPermissionQuestion(action: AskedAction): HTMLElement[] {
  switch (action.kind) {
    case 'runCommand':
      return [
        createElement('h2', { textContent: 'May the agent run this command?' }),
        ...createActionView(action),
      ];
    case 'changeFile':
      return [
        createElement('h2', { textContent: `May the agent ${describeAction(action)}?` }),
        ...createActionView(action),
      ];
    case 'useApp':
      return [
        createElement('h2', { textContent: askAboutApp(action) }),
        ...createAppActionView(action),
      ];
    default:
      return [
        createElement('h2', { textContent: askAboutWebAction(action) }),
        ...createWebActionView(action),
      ];
  }
}

function createMessageForm(goal: GoalView): HTMLElement {
  const message = createElement('textarea', {
    id: 'message',
    rows: 2,
    required: true,
    ariaLabel: 'Your next message',
    placeholder: `Write back, or say what to do next. ${KEY_HELP}`,
  });
  submitOnEnter(message);
  return createForm(
    () => sendMessage(goal.id, message.value),
    createSessionComposer(goal, message, createSubmitButton('Send')),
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
  const message = createElement('textarea', {
    id: 'message',
    rows: 2,
    ariaLabel: 'A message for the agent',
    placeholder: 'You can say what should change before it goes on',
  });
  submitOnEnter(message);
  return createForm(
    () => (message.value.trim() === '' ? resumeGoal(goal.id) : sendMessage(goal.id, message.value)),
    createElement(
      'div',
      { className: 'work-bar' },
      createElement('p', { textContent: describePause(goal) }),
      createSubmitButton('Continue'),
    ),
    goal.soloWork !== null && createSessionComposer(goal, message),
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
    ? `The work stopped because of a problem. What was finished is saved. Press Continue to try again. If it stops again, choose another model ${goal.soloWork ? 'here' : 'in Settings'}.`
    : 'The work is paused. What was finished is saved.';
}

function createSessionComposer(
  { soloWork }: GoalView,
  message: HTMLTextAreaElement,
  ...tools: HTMLElement[]
): HTMLElement {
  return createComposer(
    message,
    ...createSkillTools(message, () => soloWork?.folder ?? ''),
    sessionModel.element,
    ...tools,
  );
}

function createSkillTools(input: HTMLTextAreaElement, readFolder: () => string): HTMLElement[] {
  const { list, button } = createSkillMenu(input, readFolder);
  return [list, button];
}

function createComposer(
  input: HTMLTextAreaElement,
  ...tools: HTMLElement[]
): HTMLElement {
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
    .map(({ agentId }) => `${nameWorker(goal, agentId)}: ${readAgentState(goal, agentId).detail}`)
    .join(' \u00b7 ');
}
