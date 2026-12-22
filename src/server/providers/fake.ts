import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type {
  Answer,
  Finding,
  Question,
  RequirementContent,
  RequirementsPage,
} from '../../shared/events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from '../../shared/events.ts';
import type { Message, ModelProvider, ModelReply, ModelRequest } from '../model.ts';

const REPLY_DELAY_MS = 1200;
const MAX_SENTENCES = 12;
const UNCHECKABLE = 'It works well.';

const AUDIENCE_QUESTION: Question = {
  question: 'Who will use this?',
  why: 'It decides how simple it must be and what it must protect.',
  suggestions: ['Only me', 'My team', 'My customers'],
};

const PRIORITY_QUESTION: Question = {
  question: 'What matters most in the first version?',
  why: 'It decides what goes in first and what can wait.',
  suggestions: ['It is simple to use', 'It is ready soon', 'It looks good'],
};

type Scenario = (request: ModelRequest) => ModelReply | Promise<ModelReply>;

const scenarios: Record<string, Scenario> = {
  normal: answerFromTemplate,
  serverError: () => ({
    ok: false,
    kind: 'serverError',
    message: 'The fake model has a server error, on purpose.',
  }),
  refused: () => reply({ endState: 'refused' }),
  cutOff: (request) => ({ ...callTool(request.tools[0]?.name ?? '', {}), endState: 'cutOff' }),
  silent: () => reply({ endState: 'finished', text: 'All done.' }),
  repeats: (request) => callTool(request.tools[0]?.name ?? '', { wrong: true }),
  neverRight: (request) => callTool('unknown_tool', { turn: request.messages.length }),
  hangs: async ({ signal }) => {
    await wait(600_000, undefined, { signal });
    return reply({ endState: 'finished' });
  },
  inventsQuote: inventQuoteOnce,
  analystDisagrees: (request) => complainAboutFirst(request) ?? answerFromTemplate(request),
  alwaysFailsCheck: (request) =>
    complainAboutFirst(request) ?? rewordFirst(request) ?? answerFromTemplate(request),
  asksAboutCorrection: (request) => {
    const isFirstTurn = request.messages.length === 1;
    const canAsk = offers(request, 'share_understanding') && offers(request, 'change_requirements');
    return canAsk && isFirstTurn ? shareUnderstanding(request) : answerFromTemplate(request);
  },
  noQuestions: (request) => {
    const answered = answerFromTemplate(request);
    if (answered.ok) {
      const call = answered.message.toolCalls[0];
      if (call?.name === 'share_understanding') {
        call.input = { ...(call.input as object), questions: [] };
      }
    }
    return answered;
  },
};

export function createFakeProvider(scenarioName: string): ModelProvider {
  const scenario = scenarios[scenarioName];
  if (!scenario) {
    throw new Error(
      `Unknown fake scenario "${scenarioName}". Use one of: ${Object.keys(scenarios).join(', ')}`,
    );
  }
  return {
    id: 'fake',
    label: 'Fake model',
    isFake: true,
    findSetupProblem: () => null,
    async requestReply(request) {
      await wait(REPLY_DELAY_MS, undefined, { signal: request.signal });
      return scenario(request);
    },
  };
}

function answerFromTemplate(request: ModelRequest): ModelReply {
  if (offers(request, 'report_check')) return checkPage(request);
  if (offers(request, 'change_requirements')) return changePage(request);
  const hasShared = request.messages.some((message) => message.role === 'toolResults');
  if (offers(request, 'share_understanding') && !hasShared) return shareUnderstanding(request);
  return callTool('save_requirements', writePage(request));
}

function shareUnderstanding(request: ModelRequest): ModelReply {
  return callTool('share_understanding', {
    summary:
      'This is the fake model. It repeats your sentences and understands nothing. A real model will explain your idea in its own words here.',
    points: splitIntoSentences(readOwnerWords(request.messages)),
    questions: [AUDIENCE_QUESTION, PRIORITY_QUESTION],
  });
}

function writePage(request: ModelRequest): Omit<RequirementsPage, 'requirements'> & {
  requirements: RequirementContent[];
} {
  const sentences = splitIntoSentences(readOwnerWords(request.messages));
  const answers = readAnswers(request.messages);
  const audience = findAnswer(answers, AUDIENCE_QUESTION);
  const priority = findAnswer(answers, PRIORITY_QUESTION);
  const requirements: RequirementContent[] = sentences.map((sentence, index) => ({
    text: capitalize(sentence),
    doneWhen: index === 0 ? UNCHECKABLE : describeProof(sentence),
    basis: 'ownerSaid',
    support: sentence,
  }));
  if (priority === OWNER_LEAVES_IT_TO_ANALYST) {
    requirements.push({
      text: 'The first version is simple to use.',
      doneWhen: 'A new user finishes the main job without help.',
      basis: 'assumed',
      support: 'You let the analyst decide, and simple is the safest start.',
    });
  } else if (priority) {
    requirements.push({
      text: `In the first version, this matters most: ${priority}.`,
      doneWhen: 'You can name nothing that was put before it.',
      basis: 'ownerSaid',
      support: priority,
    });
  }
  return {
    title: capitalize((sentences[0] ?? 'New idea').slice(0, 60)),
    goal: capitalize(sentences[0] ?? 'New idea'),
    audience: audience && audience !== OWNER_LEAVES_IT_TO_ANALYST ? audience : 'You (assumed)',
    requirements,
    notIncluded: [
      { text: 'Everything you did not mention', reason: 'The fake model cannot think of more.' },
    ],
    stillOpen: answers.filter(({ answer }) => answer === '').map(({ question }) => question),
  };
}

function checkPage(request: ModelRequest): ModelReply {
  const findings: Finding[] = readPage(request.messages)
    .requirements.filter((requirement) => requirement.doneWhen === UNCHECKABLE)
    .map((requirement) => ({
      where: requirement.id,
      problem: `Nobody can check "${UNCHECKABLE}" Say what a person can see or try.`,
    }));
  return callTool('report_check', { findings });
}

function changePage(request: ModelRequest): ModelReply {
  const page = readPage(request.messages);
  const correction = readBlocks(request.messages, 'correction').at(-1);
  if (correction) {
    return callTool('change_requirements', {
      set: splitIntoSentences(correction).map((sentence) => ({
        id: 'new',
        text: capitalize(sentence),
        doneWhen: describeProof(sentence),
        basis: 'ownerSaid',
        support: sentence,
      })),
      remove: [],
    });
  }
  const uncheckable = page.requirements.filter(({ doneWhen }) => doneWhen === UNCHECKABLE);
  if (uncheckable.length === 0) {
    return callTool('keep_page', { reason: 'The fake analyst disagrees with QA, on purpose.' });
  }
  return callTool('change_requirements', {
    set: uncheckable.map((requirement) => ({
      ...requirement,
      doneWhen: describeProof(requirement.support),
    })),
    remove: [],
  });
}

function complainAboutFirst(request: ModelRequest): ModelReply | null {
  if (!offers(request, 'report_check')) return null;
  return callTool('report_check', {
    findings: [{ where: 'R1', problem: 'The fake QA is never satisfied, on purpose.' }],
  });
}

function rewordFirst(request: ModelRequest): ModelReply | null {
  if (!offers(request, 'keep_page')) return null;
  const [first] = readPage(request.messages).requirements;
  if (!first) return null;
  return callTool('change_requirements', {
    set: [{ ...first, doneWhen: `${first.doneWhen} Reworded.` }],
    remove: [],
  });
}

function inventQuoteOnce(request: ModelRequest): ModelReply {
  const answered = answerFromTemplate(request);
  const wasRejected = request.messages.some(
    (message) =>
      message.role === 'toolResults' && message.results.some((result) => !result.succeeded),
  );
  if (!answered.ok || wasRejected) return answered;
  const call = answered.message.toolCalls[0];
  if (call?.name !== 'save_requirements') return answered;
  const page = call.input as ReturnType<typeof writePage>;
  const [first, ...rest] = page.requirements;
  if (!first) return answered;
  call.input = {
    ...page,
    requirements: [{ ...first, support: 'words the owner never said' }, ...rest],
  };
  return answered;
}

function offers(request: ModelRequest, toolName: string): boolean {
  return request.tools.some((tool) => tool.name === toolName);
}

function callTool(name: string, input: unknown): Extract<ModelReply, { ok: true }> {
  return reply({ endState: 'toolCalls', toolCalls: [{ id: `fake_${randomUUID()}`, name, input }] });
}

function reply({
  endState,
  text = '',
  toolCalls = [],
}: {
  endState: Extract<ModelReply, { ok: true }>['endState'];
  text?: string;
  toolCalls?: { id: string; name: string; input: unknown }[];
}): Extract<ModelReply, { ok: true }> {
  return {
    ok: true,
    message: { role: 'assistant', text, toolCalls, raw: null },
    endState,
    usage: { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0 },
  };
}

function readOwnerWords(messages: Message[]): string {
  return readBlocks(messages, 'owner_words').join('\n');
}

function readAnswers(messages: Message[]): Answer[] {
  return readBlocks(messages, 'answers').flatMap((block) =>
    [...block.matchAll(/^Q: (.*)\nA: (.*)$/gm)].map(([, question = '', answer = '']) => ({
      question,
      answer: answer === '(no answer)' ? '' : answer,
    })),
  );
}

function readPage(messages: Message[]): RequirementsPage {
  return JSON.parse(readBlocks(messages, 'page').at(-1) ?? '') as RequirementsPage;
}

function readBlocks(messages: Message[], tag: string): string[] {
  const pattern = new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`, 'g');
  return messages
    .flatMap((message) => {
      if (message.role === 'user') return [message.text];
      if (message.role === 'toolResults') return message.results.map((result) => result.text);
      return [];
    })
    .flatMap((text) => [...text.matchAll(pattern)].map((match) => match[1] ?? ''));
}

function findAnswer(answers: Answer[], { question }: Question): string {
  return answers.find((answer) => answer.question === question)?.answer ?? '';
}

function splitIntoSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim().slice(0, 500))
    .filter((sentence) => sentence !== '')
    .slice(0, MAX_SENTENCES);
}

function describeProof(sentence: string): string {
  const words = sentence.split(/\s+/);
  const start = words.slice(0, 12).join(' ');
  return `You can see this happen: ${start}${words.length > 12 ? '...' : ''}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
