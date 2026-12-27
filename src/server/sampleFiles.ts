import { createOwnAgentId } from '../shared/agents.ts';
import type { ReadyTeam } from '../shared/readyTeams.ts';
import { saveDocument } from './documentTool.ts';
import { readJsonFile } from './jsonFile.ts';
import { createSavePlan } from './planTool.ts';
import type { PreparedChat, PreparedIdea } from './providers/fake/preparedWork.ts';
import type { JsonSchema, ObjectSchema } from './schema.ts';
import { saveRequirements, shareUnderstanding } from './tools.ts';

const PROJECT_FILES = ['flower-shop.json', 'barber-shop.json'];
const CHAT_FILE = 'chats.json';
const STOPS = ['needsAnswers', 'needsPlanApproval', 'needsResultApproval', 'finished'] as const;

export type SampleIdea = PreparedIdea & {
  stopsAt: (typeof STOPS)[number];
  ownerResults: { taskId: string; text: string }[];
};

export type SampleProject = { name: string; team: ReadyTeam; ideas: SampleIdea[] };

export type SampleFiles = { projects: SampleProject[]; chats: PreparedChat[] };

type ProjectFile = { project: string; teamName: string; ideas: SampleIdea[] };

const someText: JsonSchema = { type: 'string', minLength: 1 };

const chatsSchema: JsonSchema = {
  type: 'array',
  minItems: 1,
  items: createTextSchema('question', 'answer'),
};

export function loadSampleFiles(folder: string, readyTeams: ReadyTeam[]): SampleFiles {
  const projectSchema = createProjectSchema(readyTeams);
  return {
    projects: PROJECT_FILES.map((fileName) => {
      const { project, teamName, ideas } = readJsonFile<ProjectFile>(
        folder,
        fileName,
        projectSchema,
      );
      const team = readyTeams.find(({ name }) => name === teamName);
      if (!team) throw new Error(`${fileName}: there is no ready team "${teamName}"`);
      for (const idea of ideas) {
        const problem = findListProblem(idea);
        if (problem) throw new Error(`${fileName}: "${idea.page.title}" ${problem}`);
      }
      return { name: project, team, ideas };
    }),
    chats: readJsonFile<PreparedChat[]>(folder, CHAT_FILE, chatsSchema),
  };
}

export function describeSampleProblem(folder: string, error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot read the sample in ${folder}: ${reason}. Correct that file, then start the app again.`;
}

function createProjectSchema(readyTeams: ReadyTeam[]): ObjectSchema {
  const readyAgents = readyTeams
    .flatMap(({ lead, members }) => [lead, ...members])
    .map(({ name }) => ({ id: createOwnAgentId(name), reportsTo: 'orchestrator' as const }));
  const documentSchema: ObjectSchema = {
    type: 'object',
    properties: {
      taskId: someText,
      document: saveDocument.inputSchema,
      flaw: createTextSchema('heading', 'text', 'problem'),
    },
    required: ['taskId', 'document'],
    additionalProperties: false,
  };
  const ideaProperties: Record<keyof SampleIdea, JsonSchema> = {
    stopsAt: { type: 'string', enum: [...STOPS] },
    text: someText,
    understanding: shareUnderstanding.inputSchema,
    answers: { type: 'array', items: createTextSchema('question', 'answer', 'doneWhen') },
    page: saveRequirements.inputSchema,
    plan: createSavePlan(readyAgents).inputSchema,
    documents: { type: 'array', items: documentSchema },
    ownerResults: { type: 'array', items: createTextSchema('taskId', 'text') },
  };
  return {
    type: 'object',
    properties: {
      project: someText,
      teamName: someText,
      ideas: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          properties: ideaProperties,
          required: Object.keys(ideaProperties),
          additionalProperties: false,
        },
      },
    },
    required: ['project', 'teamName', 'ideas'],
    additionalProperties: false,
  };
}

function createTextSchema(...names: string[]): ObjectSchema {
  return {
    type: 'object',
    properties: Object.fromEntries(names.map((name) => [name, someText])),
    required: names,
    additionalProperties: false,
  };
}

function findListProblem(idea: SampleIdea): string | null {
  const { understanding, answers, plan, documents, ownerResults } = idea;
  const listTaskIds = (isForOwner: boolean) =>
    plan.tasks.flatMap(({ worker }, index) =>
      (worker === 'owner') === isForOwner ? `T${index + 1}` : [],
    );
  return (
    findDifference(
      'answers',
      understanding.questions.map(({ question }) => question),
      answers.map(({ question }) => question),
    ) ??
    findDifference(
      'documents',
      listTaskIds(false),
      documents.map(({ taskId }) => taskId),
    ) ??
    findDifference(
      'ownerResults',
      listTaskIds(true),
      ownerResults.map(({ taskId }) => taskId),
    )
  );
}

function findDifference(listName: string, wanted: string[], found: string[]): string | null {
  return wanted.join() === found.join()
    ? null
    : `needs ${listName} for exactly these, in this order: ${wanted.join(', ')}`;
}
