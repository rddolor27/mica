import type {
  Answer,
  PageDraft,
  PlanDraft,
  RequirementContent,
  TaskDocument,
  Understanding,
} from '../../../shared/events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from '../../../shared/events.ts';
import type { ModelReply, ModelRequest } from '../../model.ts';
import {
  callTool,
  capitalize,
  describeProof,
  hasToolResult,
  isAboutDocument,
  offers,
  readAnswers,
  readBlocks,
  readOwnerWords,
  readPage,
  readTask,
  readTeam,
  removeFullStop,
  reply,
  splitIntoSentences,
} from './requestParts.ts';

const MAX_ANSWER_LENGTH = 400;
const CHANGE_HEADING = 'Your change';
const SAMPLE_CHAT_TEXT =
  'This is a sample chat, and the fake model has only one answer for it. To ask a question of your own, press **New chat** and choose a real model.';

export type PreparedAnswer = Answer & { doneWhen: string };

export type DocumentFlaw = { heading: string; text: string; problem: string };

export type PreparedDocument = { taskId: string; document: TaskDocument; flaw?: DocumentFlaw };

export type PreparedIdea = {
  text: string;
  understanding: Understanding;
  answers: PreparedAnswer[];
  page: PageDraft;
  plan: PlanDraft;
  documents: PreparedDocument[];
};

export type PreparedChat = { question: string; answer: string };

export type PreparedWork = { ideas: PreparedIdea[]; chats: PreparedChat[] };

export function answerFromPreparedWork(
  request: ModelRequest,
  { ideas, chats }: PreparedWork,
): ModelReply | null {
  if (request.tools.length === 0) return answerPreparedChat(request, chats);
  if (offers(request, 'change_requirements')) return null;
  if (offers(request, 'share_understanding') || offers(request, 'save_requirements')) {
    const words = readOwnerWords(request.messages);
    const idea = ideas.find(({ text }) => words.startsWith(text));
    return idea ? understandPreparedIdea(request, idea) : null;
  }
  const isAboutIdea = offers(request, 'save_plan') || isAboutDocument(request);
  const title = isAboutIdea ? readPage(request.messages).title : null;
  const idea = ideas.find(({ page }) => page.title === title);
  if (!idea) return null;
  if (offers(request, 'save_plan')) return savePreparedPlan(request, idea);
  if (offers(request, 'save_document')) return savePreparedDocument(request, idea);
  return offers(request, 'report_check') ? checkPreparedDocument(request, idea) : null;
}

function answerPreparedChat({ messages }: ModelRequest, chats: PreparedChat[]): ModelReply | null {
  const [first] = messages;
  const words = first?.role === 'user' ? first.text : '';
  const chat = chats.find(({ question }) => question === words);
  if (chat) return reply({ endState: 'finished', text: chat.answer });
  const earlierWork = readBlocks(messages, 'earlier_work').join('\n');
  const isFollowUp = chats.some(({ question }) => earlierWork.startsWith(`The owner: ${question}`));
  return isFollowUp ? reply({ endState: 'finished', text: SAMPLE_CHAT_TEXT }) : null;
}

function understandPreparedIdea(request: ModelRequest, idea: PreparedIdea): ModelReply {
  return offers(request, 'share_understanding') && !hasToolResult(request)
    ? callTool('share_understanding', idea.understanding)
    : callTool('save_requirements', writePreparedPage(request, idea));
}

function writePreparedPage({ messages }: ModelRequest, idea: PreparedIdea): PageDraft {
  const givenAnswers = readAnswers(messages);
  const comment = readOwnerWords(messages).slice(idea.text.length);
  const answered = idea.answers.map(({ question, doneWhen }) => ({
    question,
    doneWhen,
    answer: givenAnswers.find((given) => given.question === question)?.answer ?? '',
    suggestion: idea.understanding.questions.find((asked) => asked.question === question)
      ?.suggestions[0],
  }));
  return {
    ...idea.page,
    requirements: [
      ...idea.page.requirements,
      ...answered.filter(({ answer }) => answer !== '').map(turnAnswerIntoRequirement),
      ...splitIntoSentences(comment).map(turnSentenceIntoRequirement),
    ],
    stillOpen: [
      ...idea.page.stillOpen,
      ...answered.filter(({ answer }) => answer === '').map(({ question }) => question),
    ],
  };
}

function turnAnswerIntoRequirement({
  question,
  doneWhen,
  answer,
  suggestion = '',
}: PreparedAnswer & { suggestion?: string }): RequirementContent {
  if (answer === OWNER_LEAVES_IT_TO_ANALYST) {
    return {
      text: `${question} ${removeFullStop(suggestion)}.`,
      doneWhen,
      basis: 'assumed',
      support: 'You let the analyst decide, so this is its first suggestion.',
    };
  }
  const quote = answer.slice(0, MAX_ANSWER_LENGTH);
  return {
    text: `${question} ${removeFullStop(quote)}.`,
    doneWhen,
    basis: 'ownerSaid',
    support: quote,
  };
}

function turnSentenceIntoRequirement(sentence: string): RequirementContent {
  return {
    text: capitalize(sentence),
    doneWhen: describeProof(sentence),
    basis: 'ownerSaid',
    support: sentence,
  };
}

function savePreparedPlan(request: ModelRequest, { plan }: PreparedIdea): ModelReply | null {
  const { messages } = request;
  const teamIds = readTeam(messages).map(({ id }) => id as string);
  const isTeamComplete = plan.tasks.every(
    ({ worker }) => worker === 'owner' || teamIds.includes(worker),
  );
  if (!isTeamComplete || readBlocks(messages, 'plan').length > 0) return null;
  const requirementIds = readPage(messages).requirements.map(({ id }) => id);
  const lastIndex = plan.tasks.length - 1;
  return callTool('save_plan', {
    ...plan,
    tasks: plan.tasks.map((task, index) => ({
      ...task,
      covers:
        index === lastIndex
          ? requirementIds
          : task.covers.filter((requirementId) => requirementIds.includes(requirementId)),
    })),
  });
}

function savePreparedDocument(request: ModelRequest, idea: PreparedIdea): ModelReply | null {
  const prepared = findPreparedDocument(request, idea);
  if (!prepared) return null;
  const { document, flaw } = prepared;
  const savedDocument = readSavedDocument(request);
  const correction = readBlocks(request.messages, 'correction').at(-1);
  if (savedDocument && correction) {
    return callTool('save_document', addOwnerChange(savedDocument, correction));
  }
  if (savedDocument || !flaw) return callTool('save_document', document);
  const { heading, text } = flaw;
  return callTool('save_document', {
    ...document,
    sections: [...document.sections, { heading, text }],
  });
}

function checkPreparedDocument(request: ModelRequest, idea: PreparedIdea): ModelReply | null {
  const prepared = findPreparedDocument(request, idea);
  if (!prepared) return null;
  const { flaw } = prepared;
  const hasFlaw = readSavedDocument(request)?.sections.some(
    ({ heading, text }) => heading === flaw?.heading && text === flaw.text,
  );
  return callTool('report_check', {
    findings: flaw && hasFlaw ? [{ where: flaw.heading, problem: flaw.problem }] : [],
  });
}

function findPreparedDocument(
  request: ModelRequest,
  { plan, documents }: PreparedIdea,
): PreparedDocument | undefined {
  const { id, title } = readTask(request);
  const isPlannedTask = plan.tasks[Number(id.slice(1)) - 1]?.title === title;
  return isPlannedTask ? documents.find(({ taskId }) => taskId === id) : undefined;
}

function readSavedDocument({ messages }: ModelRequest): TaskDocument | undefined {
  const [saved] = readBlocks(messages, 'document');
  return saved === undefined ? undefined : (JSON.parse(saved) as TaskDocument);
}

function addOwnerChange(document: TaskDocument, correction: string): TaskDocument {
  const { sections } = document;
  const earlierChange = sections.find(({ heading }) => heading === CHANGE_HEADING);
  return {
    ...document,
    sections: earlierChange
      ? sections.map((section) =>
          section === earlierChange
            ? { ...section, text: `${section.text}\n${correction}` }
            : section,
        )
      : [...sections, { heading: CHANGE_HEADING, text: correction }],
  };
}
