import { type AgentId, describeAgentCounts, nameAgent } from '../shared/agents.ts';
import type { Finding, WebFinding } from '../shared/events.ts';
import { describeAction } from '../shared/askedActions.ts';
import { type ConversationItem, type GoalView, isChat } from '../shared/goalView.ts';
import type { PageChanges } from '../shared/pageChanges.ts';
import { createAppStep } from './apps/appActionView.ts';
import { countOf, createElement, createWebLink, findElement, isInView } from './dom.ts';
import {
  createCommandStep,
  describeLook,
  describeNotesReading,
} from './folderWork/actionView.ts';
import { createSentFiles } from './files/sentFiles.ts';
import { createUndoableChange, showUndoButtons } from './folderWork/undoButtons.ts';
import { createPortrait } from './office/portrait.ts';
import { createCopyButton, createFindingList } from './pageParts.ts';
import { createAnswerText } from './chat/answerText.ts';
import { showLiveMessage } from './chat/liveMessage.ts';
import { createSentChat } from './chat/sentChat.ts';
import { goToTalkEnd } from './chat/talkEnd.ts';
import { describeAllowedWebAction } from './webWork/webActionView.ts';

let shownGoalId: string | null = null;
let shownCount = 0;

export function showConversation(
  goal: GoalView | undefined,
  modelLabels: Record<string, string>,
  answerSoFar: string | undefined,
): void {
  const container = findElement('conversation');
  const isOtherGoal = shownGoalId !== (goal?.id ?? null);
  if (isOtherGoal) {
    container.replaceChildren();
    shownGoalId = goal?.id ?? null;
    shownCount = 0;
  }
  if (!goal) return;
  const newItems = goal.conversation.slice(shownCount);
  shownCount = goal.conversation.length;
  if (isChat(goal)) {
    container.append(...newItems.map((item) => createChatItem(goal.id, item)));
    showLiveMessage(container, goal, answerSoFar);
    if (isOtherGoal || newItems.some(({ kind }) => kind === 'ownerText')) goToTalkEnd();
  } else if (newItems.length > 0) {
    const isReadingTheEnd = isInView(findElement('action-area'));
    container.append(...newItems.map((item) => createConversationItem(goal.id, item)));
    if (isOtherGoal || isReadingTheEnd) {
      container.lastElementChild?.scrollIntoView({ block: 'start' });
    }
  }
  showUndoButtons(container, goal);
  showModelNames(container, modelLabels);
}

function showModelNames(container: HTMLElement, modelLabels: Record<string, string>): void {
  for (const author of container.querySelectorAll<HTMLElement>('.author[data-model-id]')) {
    const { modelId = '' } = author.dataset;
    author.textContent = modelLabels[modelId] ?? modelId;
  }
}

function createChatItem(goalId: string, item: ConversationItem): HTMLElement {
  return item.kind === 'paused' ? createChatPause(item) : createConversationItem(goalId, item);
}

function createChatPause({
  reason,
  message,
}: Extract<ConversationItem, { kind: 'paused' }>): HTMLElement {
  switch (reason) {
    case 'stoppedByOwner':
      return createNote('You', 'Stopped the answer.');
    case 'interrupted':
      return createNote('No answer', 'Mica was closed before the answer was finished.');
    default:
      return createNote('No answer', message);
  }
}

function createConversationItem(goalId: string, item: ConversationItem): HTMLElement {
  switch (item.kind) {
    case 'ownerText':
      return createOwnerMessage(
        item.text !== '' && createElement('p', { textContent: item.text }),
        item.fromChat !== undefined && createSentChat(item.fromChat),
        ...createSentFiles(item.files),
      );

    case 'understanding':
      return createAgentMessage(
        'business-analyst',
        createElement('h2', { textContent: 'This is what I understood' }),
        createElement('p', { textContent: item.understanding.summary }),
        createElement(
          'ul',
          {},
          ...item.understanding.points.map((point) =>
            createElement('li', { textContent: point }),
          ),
        ),
        item.understanding.questions.length === 0 &&
          createElement('p', { textContent: 'Everything is clear, so I have no questions.' }),
      );

    case 'ownerAnswers':
      return createOwnerMessage(
        ...item.answers.map(({ question, answer }) =>
          createElement(
            'p',
            {},
            createElement('span', { className: 'quiet', textContent: `${question} ` }),
            answer || 'No answer',
          ),
        ),
        item.comment !== '' && createElement('p', { textContent: item.comment }),
      );

    case 'webSearched':
      return item.problem === null && item.finding.sources.length > 0
        ? createWebFinding(item.searcherId, item.finding)
        : createFailedSearch(
            item.searcherId,
            item.finding.question,
            item.problem ?? 'No source on the web answered this.',
          );

    case 'webSearchFailed':
      return createFailedSearch(item.searcherId, item.question, item.message);

    case 'pageSaved':
      return createNote(
        'Business analyst',
        `Saved version ${item.version} with ${countOf(item.requirementCount, 'requirement')}.${describePageChanges(item.changes)}`,
      );

    case 'pageChecked':
      if (item.findings.length === 0) {
        return createNote('QA', `Version ${item.version} matches what you said.`);
      }
      return createProblemMessage('qa', item.findings, `version ${item.version}`);

    case 'pageKept':
      return createAgentMessage(
        'business-analyst',
        createElement('p', { textContent: 'I kept the page as it is, because I see it differently:' }),
        createElement('p', { textContent: item.reason }),
      );

    case 'planRequested':
      return createNote('You', 'Asked for a plan.');

    case 'planSaved':
      return createNote(
        'Orchestrator',
        `Saved version ${item.version} of the plan with ${countOf(item.taskCount, 'task')}.`,
      );

    case 'approved':
      return createNote('You', describeApproval(item));

    case 'workStarted':
      return createNote(
        'You',
        `Started the work. ${describeAgentCounts(item.agentCounts)} joined.`,
      );

    case 'documentSaved':
      return createNote(
        item.authorId ? nameAgent(item.authorId) : 'You',
        `Finished version ${item.version} of ${item.planTaskId}: ${item.title}`,
      );

    case 'documentChecked': {
      const checker = nameAgent(item.checkerId);
      const version = `version ${item.version} of ${item.planTaskId}`;
      return item.findings.length === 0
        ? createNote(checker, `Found no problems in ${version}.`)
        : createProblemMessage(item.checkerId, item.findings, version);
    }

    case 'taskLeftOut':
      return createNote('You', `Left out ${item.planTaskId}: ${item.title}`);

    case 'correctionWithdrawn':
      return createNote('You', `Took back this change: ${item.comment}`);

    case 'skillOpened':
      return createSkillNote(item);

    case 'appUsed':
      return createAppStep(item, item.agentId ? nameAgent(item.agentId) : 'Agent');

    case 'notesRead':
      return createNote('Agent', describeNotesReading(item));

    case 'folderLooked':
      return createNote('Agent', describeLook(item));

    case 'fileChanged':
      return createUndoableChange(goalId, item);

    case 'changeUndone':
      return createNote(
        'You',
        item.isNew ? `Removed the new file ${item.path} again.` : `Took back the change of ${item.path}.`,
      );

    case 'commandAllowed':
      return createNote('You', `Allowed this command: ${item.command}`);

    case 'commandFinished':
      return createCommandStep(item);

    case 'webPageRead':
      return createNote('Agent', `Read ${item.title || 'a page'} (${item.address}).`);

    case 'webActionAllowed':
      return createNote('You', describeAllowedWebAction(item.action));

    case 'actionRefused':
      return createNote('You', `Said no to this: ${describeAction(item.action)}. ${item.comment}`);

    case 'ownerTold':
    case 'answerCutOff':
      return createModelAnswer(item);

    case 'paused':
      return createNote('Paused', item.message);
  }
}

function createSkillNote({
  agentId,
  name,
  openedBy,
  fileName,
}: Extract<ConversationItem, { kind: 'skillOpened' }>): HTMLElement {
  if (openedBy === 'owner') return createNote('You', `Chose the skill ${name}.`);
  return createNote(
    agentId ? nameAgent(agentId) : 'Agent',
    fileName === null
      ? `Opened the skill ${name}.`
      : `Read ${fileName} from the skill ${name}.`,
  );
}

function describeApproval({
  subject,
  version,
  planTaskId,
}: Extract<ConversationItem, { kind: 'approved' }>): string {
  switch (subject) {
    case 'requirements':
    case 'plan':
      return `Approved version ${version} of the ${subject}.`;
    case 'document':
      return `Accepted version ${version} of ${planTaskId}.`;
    case 'result':
      return 'Approved the documents.';
  }
}

function createProblemMessage(agentId: AgentId, findings: Finding[], where: string): HTMLElement {
  return createAgentMessage(
    agentId,
    createElement('p', {
      textContent: `Found ${countOf(findings.length, 'problem')} in ${where}:`,
    }),
    createFindingList(findings),
  );
}

function createWebFinding(
  searcherId: AgentId,
  { question, text, sources }: WebFinding,
): HTMLElement {
  const textWithLinks = text.split(/\[(\d+)\]/).map((part, index) => {
    const source = index % 2 === 1 ? sources[Number(part) - 1] : null;
    return source ? createWebLink(source.url, `[${part}]`, source.title) : part;
  });
  return createAgentMessage(
    searcherId,
    createElement('h2', { textContent: 'I looked this up on the web' }),
    createElement('p', { className: 'quiet', textContent: question }),
    createElement('p', {}, ...textWithLinks),
    createElement(
      'ol',
      { className: 'web-sources', ariaLabel: 'Sources' },
      ...sources.map(({ url, title }) =>
        createElement('li', {}, createWebLink(url, title), ` (${new URL(url).host})`),
      ),
    ),
  );
}

function describePageChanges(changes: PageChanges | null): string {
  if (!changes) return '';
  const { added, changed, removed } = changes;
  const parts = [
    ['Added', added],
    ['Changed', changed],
    ['Removed', removed],
  ] as const;
  return parts
    .filter(([, names]) => names.length > 0)
    .map(([verb, names]) => ` ${verb}: ${names.join(', ')}.`)
    .join('');
}

function createFailedSearch(searcherId: AgentId, question: string, reason: string): HTMLElement {
  return createNote(nameAgent(searcherId), `I could not find "${question}" on the web. ${reason}`);
}

function createOwnerMessage(...content: (HTMLElement | false)[]): HTMLElement {
  return createElement(
    'article',
    { className: 'message', data: { side: 'owner' } },
    createElement('p', { className: 'author', textContent: 'You' }),
    ...content,
  );
}

function createAgentMessage(agentId: AgentId, ...content: (HTMLElement | false)[]): HTMLElement {
  return createElement(
    'article',
    { className: 'message', data: { side: 'agent' } },
    createPortrait(agentId),
    createElement('p', { className: 'author', textContent: nameAgent(agentId) }),
    ...content,
  );
}

function createModelAnswer({
  text,
  modelId,
}: Extract<ConversationItem, { kind: 'ownerTold' | 'answerCutOff' }>): HTMLElement {
  return createElement(
    'article',
    { className: 'message', data: { side: 'model' } },
    createElement('p', { className: 'author', data: { modelId: modelId ?? '' } }),
    createAnswerText(text),
    createCopyButton(text),
  );
}

function createNote(author: string, text: string): HTMLElement {
  return createElement(
    'p',
    { className: 'note' },
    createElement('strong', { textContent: `${author}: ` }),
    text,
  );
}
