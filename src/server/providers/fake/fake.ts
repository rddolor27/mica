import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { isOwnAgent, type Superior } from '../../../shared/agents.ts';
import type {
  Answer,
  AssistantMessage,
  Finding,
  OwnAgentId,
  Plan,
  PlanTask,
  Question,
  RequirementContent,
  RequirementsPage,
  TaskDocument,
} from '../../../shared/events.ts';
import { OWNER_LEAVES_IT_TO_ANALYST } from '../../../shared/events.ts';
import { FEWEST_TASKS_FOR_LEAD } from '../../../shared/ownAgents.ts';
import type {
  Message,
  ModelProvider,
  ModelReply,
  ModelRequest,
  WebSearchReply,
  WebSearchRequest,
} from '../../model.ts';

const REPLY_DELAY_MS = 1200;
const WORD_DELAY_MS = 40;
const MAX_SENTENCES = 12;
const USUAL_TASKS_SIDE_BY_SIDE = 4;
const MAX_TASKS_SIDE_BY_SIDE = 12;
const NO_USAGE = { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
const PRETEND_SOURCE = { title: 'Example page', url: 'https://example.com/' };
const UNCHECKABLE = 'It works well.';
const EXAMPLE_FILE = 'mica-example.txt';
const EXAMPLE_PAGE = 'https://example.com/';
const PRETEND_QUESTION = { question: 'What does a real model look up here?' };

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

type SearchScenario = (request: WebSearchRequest) => WebSearchReply | Promise<WebSearchReply>;

const searchScenarios: Record<string, SearchScenario> = {
  searchFails: () => ({
    ok: false,
    kind: 'serverError',
    message: 'The fake search has a server error, on purpose.',
  }),
  searchFindsNothing: () => ({ ...pretendToSearch(), text: 'I found no answer.', sources: [] }),
  searchHangs: async ({ signal }) => {
    await wait(600_000, undefined, { signal });
    return pretendToSearch();
  },
};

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
  inventsSource: (request) =>
    hasTried(request, 'search_web') && !hasFailedCall(request)
      ? callTool('save_requirements', writePage(request, `${PRETEND_SOURCE.url}invented`))
      : answerFromTemplate(request),
  searchesTooOften: (request) =>
    offers(request, 'search_web') && !hasFailedCall(request)
      ? callTool('search_web', { question: `Pretend question number ${request.messages.length}?` })
      : answerFromTemplate(request),
  asksPrivateDetail: (request) =>
    offers(request, 'search_web') && !hasFailedCall(request)
      ? callTool('search_web', { question: 'Who is someone@example.com?' })
      : answerFromTemplate(request),
  forgetsRequirement: (request) =>
    offers(request, 'save_plan') && !hasFailedCall(request)
      ? callTool('save_plan', changeFirstTask(request, { covers: [] }))
      : answerFromTemplate(request),
  forgetsLead: (request) =>
    offers(request, 'save_plan') && !hasFailedCall(request)
      ? callTool('save_plan', giveLeadTasksToWriter(request))
      : answerFromTemplate(request),
  prefersWriter: (request) =>
    offers(request, 'save_plan')
      ? callTool('save_plan', giveTeamTasksToWriter(request))
      : answerFromTemplate(request),
  plansInCircle: (request) =>
    offers(request, 'save_plan') && !hasFailedCall(request)
      ? callTool('save_plan', changeFirstTask(request, { waitsFor: ['T2'] }))
      : answerFromTemplate(request),
  needsNewRole: (request) =>
    offers(request, 'save_plan')
      ? callTool('save_plan', needNewRole(makePlan(request)))
      : answerFromTemplate(request),
  documentAlwaysFails: (request) =>
    isAboutDocument(request)
      ? (complainAboutFirst(request) ?? answerFromTemplate(request))
      : answerFromTemplate(request),
  secondTaskFails: (request) =>
    offers(request, 'save_document') && readTask(request).id === 'T2'
      ? { ok: false, kind: 'serverError', message: 'The fake writer fails here, on purpose.' }
      : answerFromTemplate(request),
  writersHang: async (request) => {
    if (offers(request, 'save_document')) {
      await wait(600_000, undefined, { signal: request.signal });
    }
    return answerFromTemplate(request);
  },
  searchFails: answerFromTemplate,
  searchFindsNothing: answerFromTemplate,
  searchHangs: answerFromTemplate,
  analystDisagrees: (request) => complainAboutFirst(request) ?? answerFromTemplate(request),
  alwaysFailsCheck: (request) =>
    complainAboutFirst(request) ?? rewordFirst(request) ?? answerFromTemplate(request),
  leavesFolder: (request) =>
    followSteps(request, [
      ['read_file', { path: '../outside.txt' }],
      ['read_file', { path: '.env' }],
      ['write_file', { path: 'C:/Windows/mica.txt', text: 'This must never be written.' }],
      tellOwner('The fake model tried to leave the folder, on purpose.'),
    ]),
  commandHangs: (request) =>
    followSteps(request, [
      ['run_command', { command: 'ping -n 600 127.0.0.1', reason: 'It takes long, on purpose.' }],
      tellOwner('The long command ended.'),
    ]),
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
      const answered = await scenario(request);
      if (answered.ok) await writeWordByWord(answered.message, request);
      return answered;
    },
    async searchWeb(request) {
      await wait(REPLY_DELAY_MS, undefined, { signal: request.signal });
      return searchScenarios[scenarioName]?.(request) ?? pretendToSearch();
    },
  };
}

async function writeWordByWord(
  { text: plainText, toolCalls }: AssistantMessage,
  { showAnswerSoFar, signal }: ModelRequest,
): Promise<void> {
  const told = toolCalls.find(({ name }) => name === 'tell_owner')?.input;
  const text = told ? (told as { text: string }).text : plainText;
  if (!showAnswerSoFar || text === '') return;
  let answerSoFar = '';
  for (const word of text.split(/(?<=\s)/)) {
    answerSoFar += word;
    showAnswerSoFar(answerSoFar);
    await wait(WORD_DELAY_MS, undefined, { signal });
  }
}

function pretendToSearch(): Extract<WebSearchReply, { ok: true }> {
  return {
    ok: true,
    text: 'This is the fake model. It did not search the web. A real model puts the fact it found here. [1]',
    sources: [PRETEND_SOURCE],
    problem: null,
    searchCount: 1,
    usage: NO_USAGE,
  };
}

function answerFromTemplate(request: ModelRequest): ModelReply {
  if (request.tools.length === 0) return answerInChat(request);
  const skillName = findMentionedSkill(request);
  if (skillName && !hasTried(request, 'use_skill')) {
    return callTool('use_skill', { name: skillName });
  }
  const appCall = useMentionedApp(request);
  if (appCall) return appCall;
  if (offers(request, 'open_page')) return workOnWeb(request);
  if (offers(request, 'list_files')) return workInFolder(request);
  if (offers(request, 'tell_owner')) return callTool(...tellOwner(writeChatAnswer(request)));
  if (offers(request, 'save_plan')) return callTool('save_plan', makePlan(request));
  if (offers(request, 'save_document')) {
    const canSearch = offers(request, 'search_web') && !hasTried(request, 'search_web');
    return canSearch && readBlocks(request.messages, 'web_findings').length === 0
      ? callTool('search_web', PRETEND_QUESTION)
      : callTool('save_document', writeDocument(request));
  }
  if (offers(request, 'report_check')) {
    return isAboutDocument(request) ? checkDocument(request) : checkPage(request);
  }
  if (offers(request, 'change_requirements')) return changePage(request);
  const hasShared = request.messages.some((message) => message.role === 'toolResults');
  if (offers(request, 'share_understanding') && !hasShared) return shareUnderstanding(request);
  if (offers(request, 'search_web') && !hasTried(request, 'search_web')) {
    return callTool('search_web', PRETEND_QUESTION);
  }
  const hasFinding = readBlocks(request.messages, 'web_findings').length > 0;
  return callTool(
    'save_requirements',
    writePage(request, hasFinding ? PRETEND_SOURCE.url : null),
  );
}

function findMentionedSkill({ messages }: ModelRequest): string | null {
  const names = readBlocks(messages, 'skills').flatMap((list) =>
    [...list.matchAll(/^([a-z0-9-]+)[ :]/gm)].map(([, name = '']) => name),
  );
  const words = readTaskWords(messages).toLowerCase();
  return names.find((name) => words.includes(name.replaceAll('-', ' '))) ?? null;
}

function useMentionedApp(request: ModelRequest): ModelReply | null {
  const { messages } = request;
  if (!offers(request, 'use_app_tool') || hasTried(request, 'use_app_tool')) return null;
  const words = readTaskWords(messages);
  const [tool] =
    readBlocks(messages, 'app_tools')
      .flatMap((list) => [...list.matchAll(/^mcp__.+?__([^\s:]+)(?=: )/gm)])
      .find(([, toolName = '']) => words.includes(toolName)) ?? [];
  if (tool === undefined) return null;
  const ownerWords = readBlocks(messages, 'owner_words').join('\n');
  const [input = '{}'] = /\{.*\}/.exec(ownerWords) ?? [];
  return callTool('use_app_tool', {
    tool,
    input,
    reason: 'This is the fake model. It uses the tool that you named.',
  });
}

function readTaskWords(messages: Message[]): string {
  return [...readBlocks(messages, 'owner_words'), ...readBlocks(messages, 'page')].join('\n');
}

function describeAppAnswer(messages: Message[]): string {
  const [answer] = readBlocks(messages, 'app_result');
  return answer === undefined ? '' : `The app answered:\n\n${answer}\n\n`;
}

function describeChosenSkills(messages: Message[]): string {
  return readBlocks(messages, 'skill')
    .map((block) => {
      const [name = '', firstLine = ''] = block.split('\n').filter((line) => line.trim() !== '');
      return `You chose the skill **${name.replace('Name: ', '')}**. It starts with: ${firstLine}\n\n`;
    })
    .join('');
}

function answerInChat(request: ModelRequest): ModelReply {
  return reply({ endState: 'finished', text: writeChatAnswer(request) });
}

function writeChatAnswer({ messages }: ModelRequest): string {
  const [first] = messages;
  const words = readOwnerWords(messages) || (first?.role === 'user' ? first.text : '');
  const files = readFiles(messages).map(({ name, firstLine }) => `- ${name}: ${firstLine}`);
  const fileText =
    files.length > 0 ? `These files came with it, with their first line:\n\n${files.join('\n')}\n\n` : '';
  const otherText = describeChosenSkills(messages) + fileText + describeAppAnswer(messages);
  return `This is the **fake model**. It only repeats you:\n\n${words}\n\n${otherText}Choose a real model next to the Send button, and it answers here.`;
}

function readFiles(messages: Message[]): { name: string; firstLine: string }[] {
  return readBlocks(messages, 'file').map((block) => {
    const [name = '', firstLine = ''] = block.split('\n').filter((line) => line.trim() !== '');
    return { name: name.replace('Name: ', ''), firstLine };
  });
}

function workInFolder(request: ModelRequest): ModelReply {
  const words = readOwnerWords(request.messages);
  const isFollowUp = readBlocks(request.messages, 'earlier_work').join().includes('You said: ');
  return followSteps(
    request,
    isFollowUp
      ? [
          ['read_file', { path: EXAMPLE_FILE }],
          [
            'change_file',
            { path: EXAMPLE_FILE, oldText: 'You said', newText: `Later: ${words}\nYou said` },
          ],
          tellOwner('This is the fake model. It tried to add your message.'),
        ]
      : [
          ['list_files', { folder: '.' }],
          tellOwner('I looked at your folder. Next I ask you two things.', true),
          ['write_file', { path: EXAMPLE_FILE, text: `You said: ${words}\n` }],
          [
            'run_command',
            { command: 'echo Hello from Mica', reason: 'It shows how a command works.' },
          ],
          tellOwner(
            `This is the fake model. It looked at your folder, and asked to write ${EXAMPLE_FILE} and to run one command. A real model does what you asked.`,
          ),
        ],
  );
}

function workOnWeb(request: ModelRequest): ModelReply {
  const isFollowUp = readBlocks(request.messages, 'earlier_work').join().includes('You said: ');
  return followSteps(
    request,
    isFollowUp
      ? [['read_page', {}], tellOwner('This is the fake model. It read the page again.')]
      : [
          [
            'open_page',
            { address: EXAMPLE_PAGE, reason: 'It shows how the agent opens a website.' },
          ],
          tellOwner(
            `This is the fake model. It asked to open ${EXAMPLE_PAGE} and read it. A real model does what you asked.`,
          ),
        ],
  );
}

type FakeStep = [toolName: string, input: unknown];

function tellOwner(text: string, workGoesOn = false): FakeStep {
  return ['tell_owner', { text, workGoesOn }];
}

function followSteps(request: ModelRequest, steps: FakeStep[]): ModelReply {
  const doneCount = request.messages.filter(
    (message) =>
      message.role === 'assistant' &&
      message.toolCalls.every(({ name }) => !['use_skill', 'use_app_tool'].includes(name)),
  ).length;
  const [toolName, input] = steps[doneCount] ?? tellOwner('All steps are done.');
  return callTool(toolName, input);
}

function shareUnderstanding(request: ModelRequest): ModelReply {
  return callTool('share_understanding', {
    summary:
      'This is the fake model. It repeats your sentences and understands nothing. A real model will explain your idea in its own words here.',
    points: splitIntoSentences(readOwnerWords(request.messages)),
    questions: [AUDIENCE_QUESTION, PRIORITY_QUESTION],
  });
}

function writePage(
  request: ModelRequest,
  sourceUrl: string | null,
): Omit<RequirementsPage, 'requirements'> & {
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
  for (const { name, firstLine } of readFiles(request.messages)) {
    requirements.push({
      text: `A real model puts a requirement here that rests on ${name}.`,
      doneWhen: 'You can find the same words in your file.',
      basis: 'inFile',
      support: `${name}: ${firstLine.slice(0, 200)}`,
    });
  }
  if (sourceUrl) {
    requirements.push({
      text: 'A real model puts a requirement here that rests on a fact from the web.',
      doneWhen: 'You can open the source and read the same fact.',
      basis: 'foundOnline',
      support: `The fake model found nothing real. ${sourceUrl}`,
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

type FakePlan = Omit<Plan, 'tasks'> & { tasks: Omit<PlanTask, 'id'>[] };

type OwnAgentOnTeam = { id: OwnAgentId; team?: string; reportsTo: Superior };

function makePlan(request: ModelRequest): FakePlan {
  const requirementIds = readPage(request.messages).requirements.map(({ id }) => id);
  const [savedPlan] = readBlocks(request.messages, 'plan').map((block) => JSON.parse(block) as Plan);
  const savedTasks = savedPlan?.tasks.map(({ id: _id, ...task }) => task);
  const corrections = readBlocks(request.messages, 'correction').flatMap(splitIntoSentences);
  return {
    summary:
      'This is the fake model. It made one task for each of your first requirements and gave them to your own agents first. The lead of a team brings its work together. Then come a decision and a summary. A real model plans the work that your idea needs.',
    tasks: [
      ...(savedTasks ?? createFixedTasks(requirementIds, readOwnAgents(request.messages))),
      ...corrections.map((correction) => ({
        title: capitalize(correction),
        worker: 'owner' as const,
        newRoleName: '',
        result: 'What you asked for in your correction.',
        doneWhen: describeProof(correction),
        covers: requirementIds.slice(0, 1),
        waitsFor: [],
      })),
    ],
    risks: ['The fake model cannot see real risks. Choose a real model in Settings.'],
  };
}

function createFixedTasks(requirementIds: string[], ownAgents: OwnAgentOnTeam[]): FakePlan['tasks'] {
  const leads = ownAgents.filter(({ id }) => ownAgents.some(({ reportsTo }) => reportsTo === id));
  const specialists = ownAgents.filter((agent) => !leads.includes(agent));
  const taskCount = Math.max(USUAL_TASKS_SIDE_BY_SIDE, specialists.length);
  const firstTasks = requirementIds
    .slice(0, Math.min(MAX_TASKS_SIDE_BY_SIDE - leads.length, taskCount))
    .map((requirementId, index) => ({
      title: `Describe how ${requirementId} works.`,
      worker: specialists[index]?.id ?? ('writer' as const),
      newRoleName: '',
      result: `A short description of ${requirementId}.`,
      doneWhen: `A reader can explain ${requirementId} after reading it once.`,
      covers: [requirementId],
      waitsFor: [],
    }));
  const firstIds = nameTasks(firstTasks);
  const leadTasks = leads.flatMap(({ id: leadId, team }) => {
    const memberIds = specialists.filter(({ reportsTo }) => reportsTo === leadId).map(({ id }) => id);
    const teamTaskIds = firstIds.filter((_, index) =>
      memberIds.some((memberId) => memberId === firstTasks[index]?.worker),
    );
    return teamTaskIds.length < FEWEST_TASKS_FOR_LEAD
      ? []
      : [bringTogether(leadId, team, teamTaskIds, requirementIds)];
  });
  const joinedIds = leadTasks.flatMap(({ waitsFor }) => waitsFor);
  const openIds = nameTasks([...firstTasks, ...leadTasks]).filter((id) => !joinedIds.includes(id));
  return [
    ...firstTasks,
    ...leadTasks,
    {
      title: 'Decide what comes first.',
      worker: 'owner',
      newRoleName: '',
      result: 'Your decision.',
      doneWhen: 'You have named one thing.',
      covers: requirementIds.slice(0, 1),
      waitsFor: openIds,
    },
    {
      title: 'Write the summary.',
      worker: 'writer',
      newRoleName: '',
      result: 'One page that puts everything together.',
      doneWhen: 'Every earlier document is in the summary.',
      covers: requirementIds,
      waitsFor: [...openIds, `T${firstTasks.length + leadTasks.length + 1}`],
    },
  ];
}

function bringTogether(
  leadId: OwnAgentId,
  teamName: string | undefined,
  teamTaskIds: string[],
  requirementIds: string[],
): FakePlan['tasks'][number] {
  return {
    title: `Bring the work of the ${teamName} team together.`,
    worker: leadId,
    newRoleName: '',
    result: 'One document made out of the documents of the team.',
    doneWhen: 'Every document of the team is in it.',
    covers: requirementIds.filter((_, index) => teamTaskIds.includes(`T${index + 1}`)),
    waitsFor: teamTaskIds,
  };
}

function nameTasks(tasks: unknown[]): string[] {
  return tasks.map((_, index) => `T${index + 1}`);
}

function writeDocument(request: ModelRequest): TaskDocument {
  const task = readTask(request);
  const isFirstVersion = readBlocks(request.messages, 'document').length === 0;
  const earlierTitles = readBlocks(request.messages, 'earlier_document').map(
    (block) => (JSON.parse(block) as TaskDocument).title,
  );
  return {
    title: removeFullStop(task.title),
    summary: 'This is the fake model. A real model writes the document here.',
    sections: [
      {
        heading: removeFullStop(task.result),
        text: isFirstVersion && task.id === 'T1' ? UNCHECKABLE : describeProof(task.doneWhen),
      },
      ...(earlierTitles.length > 0
        ? [{ heading: 'Built on', text: earlierTitles.map((title) => `- ${title}`).join('\n') }]
        : []),
      ...readBlocks(request.messages, 'correction').map((correction) => ({
        heading: 'Your change',
        text: correction,
      })),
      ...readBlocks(request.messages, 'app_result').map((answer) => ({
        heading: 'From an app',
        text: answer,
      })),
      ...(readBlocks(request.messages, 'web_findings').length > 0
        ? [{ heading: 'Sources', text: `[1] ${PRETEND_SOURCE.title}: ${PRETEND_SOURCE.url}` }]
        : []),
    ],
    openPoints: ['The fake model knows no facts.'],
  };
}

function removeFullStop(text: string): string {
  return text.replace(/\.$/, '');
}

function checkDocument(request: ModelRequest): ModelReply {
  const [document] = readBlocks(request.messages, 'document').map(
    (block) => JSON.parse(block) as TaskDocument,
  );
  const findings: Finding[] = (document?.sections ?? [])
    .filter(({ text }) => text === UNCHECKABLE)
    .map(({ heading }) => ({
      where: heading,
      problem: `"${UNCHECKABLE}" does not show this: ${readTask(request).doneWhen}`,
    }));
  return callTool('report_check', { findings });
}

function isAboutDocument(request: ModelRequest): boolean {
  return readBlocks(request.messages, 'task').length > 0;
}

function readTask(request: ModelRequest): PlanTask {
  return JSON.parse(readBlocks(request.messages, 'task').at(-1) ?? '') as PlanTask;
}

function needNewRole(plan: FakePlan): FakePlan {
  const [firstTask, ...otherTasks] = plan.tasks;
  if (!firstTask) return plan;
  const newTask = { ...firstTask, worker: 'newRole' as const, newRoleName: 'Researcher' };
  return { ...plan, tasks: [newTask, ...otherTasks] };
}

function giveLeadTasksToWriter(request: ModelRequest): FakePlan {
  const superiors = readOwnAgents(request.messages).map(({ reportsTo }) => reportsTo);
  return giveTasksToWriter(makePlan(request), superiors);
}

function giveTeamTasksToWriter(request: ModelRequest): FakePlan {
  const ownAgentIds = readOwnAgents(request.messages).map(({ id }) => id);
  return giveTasksToWriter(makePlan(request), ownAgentIds);
}

function giveTasksToWriter(plan: FakePlan, agentIds: string[]): FakePlan {
  return {
    ...plan,
    tasks: plan.tasks.map((task) =>
      agentIds.includes(task.worker) ? { ...task, worker: 'writer' } : task,
    ),
  };
}

function changeFirstTask(
  request: ModelRequest,
  change: Partial<FakePlan['tasks'][number]>,
): FakePlan {
  const plan = makePlan(request);
  const [firstTask] = plan.tasks;
  return firstTask ? { ...plan, tasks: [{ ...firstTask, ...change }] } : plan;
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
  if (!answered.ok || hasFailedCall(request)) return answered;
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

function hasFailedCall(request: ModelRequest): boolean {
  return request.messages.some(
    (message) =>
      message.role === 'toolResults' && message.results.some((result) => !result.succeeded),
  );
}

function hasTried(request: ModelRequest, toolName: string): boolean {
  return request.messages.some(
    (message) =>
      message.role === 'assistant' && message.toolCalls.some(({ name }) => name === toolName),
  );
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
    usage: NO_USAGE,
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

function readOwnAgents(messages: Message[]): OwnAgentOnTeam[] {
  const team = JSON.parse(readBlocks(messages, 'team').at(-1) ?? '') as OwnAgentOnTeam[];
  return team.filter(({ id }) => isOwnAgent(id));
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
