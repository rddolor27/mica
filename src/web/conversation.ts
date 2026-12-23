import { describeAgentCounts, nameAgent } from '../shared/agents.ts';
import type { Finding, WebFinding } from '../shared/events.ts';
import type { ConversationItem, GoalView } from '../shared/goalView.ts';
import type { PageChanges } from '../shared/pageChanges.ts';
import { countOf, createElement, createWebLink, findElement } from './dom.ts';
import { createFindingList } from './pageParts.ts';

let shownGoalId: string | null = null;
let shownCount = 0;

export function showConversation(goal: GoalView | undefined): void {
  const container = findElement('conversation');
  const isOtherGoal = shownGoalId !== (goal?.id ?? null);
  const isReadingTheEnd = isInView(findElement('action-area'));
  if (isOtherGoal) {
    container.replaceChildren();
    shownGoalId = goal?.id ?? null;
    shownCount = 0;
  }
  if (!goal || goal.conversation.length === shownCount) return;
  container.append(...goal.conversation.slice(shownCount).map(createConversationItem));
  shownCount = goal.conversation.length;
  if (isOtherGoal || isReadingTheEnd) {
    container.lastElementChild?.scrollIntoView({ block: 'start' });
  }
}

function isInView(element: HTMLElement): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  return top < window.innerHeight && bottom > 0;
}

function createConversationItem(item: ConversationItem): HTMLElement {
  switch (item.kind) {
    case 'ownerText':
      return createMessage('You', 'owner', createElement('p', { textContent: item.text }));

    case 'understanding':
      return createMessage(
        'Business analyst',
        'agent',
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
      return createMessage(
        'You',
        'owner',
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
        ? createWebFinding(item.finding)
        : createFailedSearch(
            item.finding.question,
            item.problem ?? 'No source on the web answered this.',
          );

    case 'webSearchFailed':
      return createFailedSearch(item.question, item.message);

    case 'pageSaved':
      return createNote(
        'Business analyst',
        `Saved version ${item.version} with ${countOf(item.requirementCount, 'requirement')}.${describePageChanges(item.changes)}`,
      );

    case 'pageChecked':
      if (item.findings.length === 0) {
        return createNote('QA', `Version ${item.version} matches what you said.`);
      }
      return createProblemMessage('QA', item.findings, `version ${item.version}`);

    case 'pageKept':
      return createMessage(
        'Business analyst',
        'agent',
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
        : createProblemMessage(checker, item.findings, version);
    }

    case 'taskLeftOut':
      return createNote('You', `Left out ${item.planTaskId}: ${item.title}`);

    case 'correctionWithdrawn':
      return createNote('You', `Took back this change: ${item.comment}`);

    case 'paused':
      return createNote('Paused', item.message);
  }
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

function createProblemMessage(author: string, findings: Finding[], where: string): HTMLElement {
  return createMessage(
    author,
    'agent',
    createElement('p', {
      textContent: `Found ${countOf(findings.length, 'problem')} in ${where}:`,
    }),
    createFindingList(findings),
  );
}

function createWebFinding({ question, text, sources }: WebFinding): HTMLElement {
  const textWithLinks = text.split(/\[(\d+)\]/).map((part, index) => {
    const source = index % 2 === 1 ? sources[Number(part) - 1] : null;
    return source ? createWebLink(source.url, `[${part}]`, source.title) : part;
  });
  return createMessage(
    'Business analyst',
    'agent',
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

function createFailedSearch(question: string, reason: string): HTMLElement {
  return createNote('Business analyst', `I could not find "${question}" on the web. ${reason}`);
}

function createMessage(
  author: string,
  side: 'owner' | 'agent',
  ...content: (HTMLElement | false)[]
): HTMLElement {
  return createElement(
    'article',
    { className: 'message', data: { side } },
    createElement('p', { className: 'author', textContent: author }),
    ...content,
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
