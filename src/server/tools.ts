import type {
  Finding,
  LeftOut,
  Requirement,
  RequirementContent,
  RequirementsPage,
  Understanding,
} from '../shared/events.ts';
import { collectQuotableWords, type GoalView } from '../shared/goalView.ts';
import { splitAtSources } from '../shared/webSources.ts';
import { findWorkTask } from '../shared/work.ts';
import { saveDocument } from './documentTool.ts';
import { createSavePlan, type PlanAuthor } from './planTool.ts';
import type { JsonSchema } from './schema.ts';
import { describeOwnerAnswer, describeWebFindings } from './taskMessage.ts';
import {
  fail,
  shortText,
  succeed,
  type Tool,
  type ToolContext,
  type ToolOutcome,
} from './toolParts.ts';

const SENTENCE_BREAK = /(?<=[.!?\u2026])\s+/;
const MIN_WORDS_IN_JOINED_SENTENCE = 3;

const requirementProperties: Record<string, JsonSchema> = {
  text: shortText('One thing the result must do, in one plain sentence.'),
  doneWhen: shortText('What a person can see or try to know that it works.'),
  basis: {
    type: 'string',
    enum: ['ownerSaid', 'inFile', 'foundOnline', 'assumed'],
    description:
      'ownerSaid when the owner asked for it, inFile when it stands in a file that the owner attached, foundOnline when it comes from a web search, assumed when you filled a gap.',
  },
  support: shortText(
    'For ownerSaid: words copied exactly from the owner. For inFile: the name of the file, a colon, then words copied exactly from one place in it. For foundOnline: the fact, then the full address of its source. For assumed: why you assumed it.',
  ),
};

const leftOutList: JsonSchema = {
  type: 'array',
  maxItems: 20,
  description: 'What is left out, with the reason.',
  items: {
    type: 'object',
    properties: { text: shortText('What is left out.'), reason: shortText('Why.') },
    required: ['text', 'reason'],
    additionalProperties: false,
  },
};

const openQuestionList: JsonSchema = {
  type: 'array',
  maxItems: 20,
  description: 'Questions that still have no answer.',
  items: shortText('One question.'),
};

const searchTheWeb: Tool = {
  name: 'search_web',
  description:
    'Look up one fact on the web that your result depends on, such as a rule, a price, a limit, or how an existing product works. Returns a short answer with its sources. Each search costs money and there are only a few for each task, so leave out what only the owner knows and what does not change your result.',
  inputSchema: {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        minLength: 5,
        maxLength: 200,
        description:
          'One question that makes sense on its own. It leaves this computer, so leave out names, contact details and private plans of the owner.',
      },
    },
    required: ['question'],
    additionalProperties: false,
  },
  async execute(input, context) {
    const { question } = input as { question: string };
    const outcome = await context.searchWeb(question);
    return outcome.ok
      ? succeed(describeWebFindings([outcome.finding]))
      : fail(
          `${outcome.message} Go on without this fact. ${context.planTaskId ? 'Put the question in openPoints.' : 'Mark what you fill in as "assumed", or put the question in stillOpen.'}`,
        );
  },
};

const shareUnderstanding: Tool = {
  name: 'share_understanding',
  description:
    'Tell the owner what you understood and ask what is unclear. The owner answers before you get the result. Can be used once in a task. Send an empty list of questions when everything is clear.',
  inputSchema: {
    type: 'object',
    properties: {
      summary: shortText('What the owner wants, in two or three plain sentences.'),
      points: {
        type: 'array',
        minItems: 1,
        maxItems: 30,
        description: 'Each separate thing the owner asked for, also what was said only once.',
        items: shortText('One thing.'),
      },
      questions: {
        type: 'array',
        maxItems: 4,
        description: 'Only questions whose answer changes the requirements.',
        items: {
          type: 'object',
          properties: {
            question: shortText('One short question.'),
            why: shortText('What the answer changes.'),
            suggestions: {
              type: 'array',
              minItems: 2,
              maxItems: 4,
              description: 'Possible answers, the one you recommend first.',
              items: shortText('One possible answer.'),
            },
          },
          required: ['question', 'why', 'suggestions'],
          additionalProperties: false,
        },
      },
    },
    required: ['summary', 'points', 'questions'],
    additionalProperties: false,
  },
  execute(input, context) {
    const understanding = input as Understanding;
    for (const event of context.runEvents) {
      if (event.type === 'owner.answered' && event.data.callId === context.callId) {
        return succeed(describeOwnerAnswer(event.data));
      }
    }
    const isShared = context.runEvents.some(
      (event) => event.type === 'understanding.shared' && event.data.callId === context.callId,
    );
    if (isShared) return { status: 'waitingForOwner' };
    if (context.runEvents.some((event) => event.type === 'understanding.shared')) {
      return fail(
        'You have already asked the owner in this task. Finish it now, and put what is still unclear in stillOpen.',
      );
    }
    context.record({
      type: 'understanding.shared',
      data: { callId: context.callId, understanding },
    });
    if (understanding.questions.length > 0) return { status: 'waitingForOwner' };
    return succeed('Shared with the owner. There were no questions, so finish your task now.');
  },
};

const saveRequirements: Tool = {
  name: 'save_requirements',
  description:
    'Save the finished requirements page. This ends your task. A quote that is not in the words of the owner is rejected, and so is a source that no search returned.',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 80, description: 'A short name.' },
      goal: shortText('What the owner wants to reach, in one or two sentences.'),
      audience: shortText('Who will use the result.'),
      requirements: {
        type: 'array',
        minItems: 1,
        maxItems: 40,
        items: {
          type: 'object',
          properties: requirementProperties,
          required: ['text', 'doneWhen', 'basis', 'support'],
          additionalProperties: false,
        },
      },
      notIncluded: leftOutList,
      stillOpen: openQuestionList,
    },
    required: ['title', 'goal', 'audience', 'requirements', 'notIncluded', 'stillOpen'],
    additionalProperties: false,
  },
  execute(input, context) {
    const draft = input as Omit<RequirementsPage, 'requirements'> & {
      requirements: RequirementContent[];
    };
    const page: RequirementsPage = {
      ...draft,
      requirements: draft.requirements.map((content, index) => ({
        id: `R${index + 1}`,
        ...content,
      })),
    };
    return savePage(page, page.requirements, context);
  },
};

const changeRequirements: Tool = {
  name: 'change_requirements',
  description:
    'Change parts of the saved page. This ends your task. Send only what changes: everything you leave out stays exactly as it is.',
  inputSchema: {
    type: 'object',
    properties: {
      goal: shortText('The new goal.'),
      audience: shortText('The new audience.'),
      set: {
        type: 'array',
        maxItems: 40,
        description: 'Requirements to replace or add, each one complete.',
        items: {
          type: 'object',
          properties: {
            id: shortText('The id of the requirement to replace, such as R3, or "new".'),
            ...requirementProperties,
          },
          required: ['id', 'text', 'doneWhen', 'basis', 'support'],
          additionalProperties: false,
        },
      },
      remove: {
        type: 'array',
        maxItems: 40,
        description: 'Ids of requirements to remove.',
        items: shortText('An id, such as R3.'),
      },
      notIncluded: leftOutList,
      stillOpen: openQuestionList,
    },
    required: ['set', 'remove'],
    additionalProperties: false,
  },
  execute(input, context) {
    const current = context.goal.page;
    if (!current) return fail('There is no page to change yet.');
    const change = input as RequirementsChange;
    const knownIds = new Set(current.requirements.map((requirement) => requirement.id));
    const unknownId = [...change.remove, ...change.set.map((requirement) => requirement.id)].find(
      (id) => id !== 'new' && !knownIds.has(id),
    );
    if (unknownId) {
      return fail(
        `Not saved. There is no requirement ${unknownId}. The page has: ${[...knownIds].join(', ')}. To add a requirement, give it the id "new". The app numbers it.`,
      );
    }

    const page = changePage(current, change);
    if (page.requirements.length === 0) return fail('A page needs at least one requirement.');
    if (JSON.stringify(page) === JSON.stringify(current)) return fail('This changes nothing.');
    return savePage(page, change.set, context);
  },
};

const keepPage: Tool = {
  name: 'keep_page',
  description:
    'Leave the page as it is because every QA finding is wrong. This ends your task. The owner reads your reason next to the findings and decides.',
  inputSchema: {
    type: 'object',
    properties: {
      reason: shortText('Why the findings are wrong, with the words of the owner that show it.'),
    },
    required: ['reason'],
    additionalProperties: false,
  },
  execute(input, context) {
    const { reason } = input as { reason: string };
    context.record({ type: 'page.kept', data: { version: context.goal.pageVersion, reason } });
    return succeed('The owner will decide.', { completesRun: true });
  },
};

const reportCheck: Tool = {
  name: 'report_check',
  description:
    'Report what you found. This ends your task. An empty list of findings means that it passes.',
  inputSchema: {
    type: 'object',
    properties: {
      findings: {
        type: 'array',
        maxItems: 30,
        items: {
          type: 'object',
          properties: {
            where: shortText(
              'On a page: the requirement id, such as R3. In a document: the heading. Or "missing".',
            ),
            problem: shortText('What is wrong, with the words that show it.'),
          },
          required: ['where', 'problem'],
          additionalProperties: false,
        },
      },
    },
    required: ['findings'],
    additionalProperties: false,
  },
  execute(input, context) {
    const { findings } = input as { findings: Finding[] };
    const { goal, planTaskId } = context;
    if (goal.work && planTaskId) {
      const { version } = findWorkTask(goal.work, planTaskId);
      context.record({ type: 'document.checked', data: { planTaskId, version, findings } });
      return succeed('Reported.', { completesRun: true });
    }
    context.record({
      type: 'page.checked',
      data: { version: goal.pageVersion, findings },
    });
    return succeed('Reported.', { completesRun: true });
  },
};

export function createTools(authors: PlanAuthor[], otherTools: Tool[]): Tool[] {
  return [
    searchTheWeb,
    shareUnderstanding,
    saveRequirements,
    changeRequirements,
    keepPage,
    reportCheck,
    createSavePlan(authors),
    saveDocument,
    ...otherTools,
  ];
}

type RequirementsChange = {
  goal?: string;
  audience?: string;
  set: Requirement[];
  remove: string[];
  notIncluded?: LeftOut[];
  stillOpen?: string[];
};

function changePage(current: RequirementsPage, change: RequirementsChange): RequirementsPage {
  const replacements = new Map(change.set.map((requirement) => [requirement.id, requirement]));
  const kept = current.requirements
    .filter((requirement) => !change.remove.includes(requirement.id))
    .map((requirement) => replacements.get(requirement.id) ?? requirement);
  const highestNumber = Math.max(
    ...current.requirements.map((requirement) => Number(requirement.id.slice(1))),
  );
  const added = change.set
    .filter((requirement) => requirement.id === 'new')
    .map((requirement, index) => ({ ...requirement, id: `R${highestNumber + index + 1}` }));
  return {
    title: current.title,
    goal: change.goal ?? current.goal,
    audience: change.audience ?? current.audience,
    requirements: [...kept, ...added],
    notIncluded: change.notIncluded ?? current.notIncluded,
    stillOpen: change.stillOpen ?? current.stillOpen,
  };
}

function savePage(
  page: RequirementsPage,
  writtenRequirements: RequirementContent[],
  context: ToolContext,
): ToolOutcome {
  const inventedQuotes = findInventedQuotes(writtenRequirements, collectQuotableWords(context.goal));
  if (inventedQuotes.length > 0) {
    return fail(
      `Not saved. The owner never said: ${inventedQuotes.map((quote) => `"${quote}"`).join('; ')}. Copy the exact words, or use the basis "assumed".`,
    );
  }
  const inventedParts = findInventedFileParts(writtenRequirements, context);
  if (inventedParts.length > 0) {
    return fail(
      `Not saved. No attached file says: ${inventedParts.map((support) => `"${support}"`).join('; ')}. Write the name of the file, a colon, then its exact words from one place, or use the basis "assumed".`,
    );
  }
  const unknownSources = findUnknownSources(writtenRequirements, context.goal);
  if (unknownSources.length > 0) {
    return fail(
      `Not saved. No search returned the source of: ${unknownSources.map((support) => `"${support}"`).join('; ')}. Copy the full address from a search result, or use the basis "assumed".`,
    );
  }
  context.record({
    type: 'page.saved',
    data: { version: context.goal.pageVersion + 1, page },
  });
  return succeed('Saved.', { completesRun: true });
}

function findInventedQuotes(requirements: RequirementContent[], ownerWords: string[]): string[] {
  const spoken = ownerWords.map(normalizeQuote);
  return requirements
    .filter((requirement) => requirement.basis === 'ownerSaid')
    .map((requirement) => requirement.support)
    .filter((quote) => !isSpoken(quote, spoken) && !isJoinedFromSpokenSentences(quote, spoken));
}

function findInventedFileParts(
  requirements: RequirementContent[],
  { readFiles }: ToolContext,
): string[] {
  const supports = requirements
    .filter(({ basis }) => basis === 'inFile')
    .map(({ support }) => support);
  if (supports.length === 0) return [];
  const files = readFiles().map(({ name, text }) => ({ start: `${name}:`, text: normalizeQuote(text) }));
  return supports.filter(
    (support) =>
      !files.some(({ start, text }) => {
        const quote = support.slice(start.length);
        return (
          support.startsWith(start) &&
          (isSpoken(quote, [text]) || isJoinedFromSpokenSentences(quote, [text]))
        );
      }),
  );
}

function isSpoken(quote: string, spoken: string[]): boolean {
  const wanted = normalizeQuote(quote);
  return wanted !== '' && spoken.some((words) => words.includes(wanted));
}

function isJoinedFromSpokenSentences(quote: string, spoken: string[]): boolean {
  const sentences = quote.split(SENTENCE_BREAK).map(normalizeQuote).filter(Boolean);
  return (
    sentences.length > 1 &&
    sentences.every(
      (sentence) =>
        sentence.split(' ').length >= MIN_WORDS_IN_JOINED_SENTENCE && isSpoken(sentence, spoken),
    )
  );
}

function findUnknownSources(requirements: RequirementContent[], goal: GoalView): string[] {
  return requirements
    .filter(({ basis }) => basis === 'foundOnline')
    .map(({ support }) => support)
    .filter((support) => {
      const kinds = splitAtSources(support, goal.webFindings).map(({ kind }) => kind);
      return !kinds.includes('knownSource') || kinds.includes('unknownSource');
    });
}

function normalizeQuote(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/^["'\s.\u2026]+|["'\s.\u2026]+$/g, '');
}
