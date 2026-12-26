import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { basename, extname, join } from 'node:path';
import type {
  Answer,
  ApprovalSubject,
  EventDataByType,
  HarnessEvent,
} from '../shared/events.ts';
import { type AppChange, type AppSetup, MAX_APP_SETUP_LENGTH } from '../shared/apps.ts';
import { MAX_FILE_BYTES, MAX_FILES_AT_ONCE } from '../shared/attachedFiles.ts';
import { MAX_PROJECT_NAME_LENGTH, MAX_TITLE_LENGTH } from '../shared/projects.ts';
import type { EngineAction, ModelAction } from '../shared/engines.ts';
import type { LiveAnswer } from '../shared/liveAnswer.ts';
import type { MainColourId } from '../shared/mainColours.ts';
import type { Settings } from '../shared/settings.ts';
import {
  MAX_OWN_SKILLS,
  MAX_SKILL_DESCRIPTION_LENGTH,
  MAX_SKILL_INSTRUCTIONS_LENGTH,
  MAX_SKILL_NAME_LENGTH,
  type SkillChanges,
} from '../shared/skills.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import type { AppKeeper, SetupSource } from './apps/appKeeper.ts';
import { appSetupSchema, appSignInSchema } from './apps/appShelf.ts';
import { SIGN_IN_RETURN_PATH, writeSignInPage } from './apps/signIn/signInPage.ts';
import {
  colourLogo,
  LOGO_FILE_NAME,
  MAIN_COLOUR_STYLE_PATH,
  writeMainColourStyle,
} from './colouredFiles.ts';
import { checkConnection } from './connectionCheck.ts';
import type { EngineDetector } from './engines/detection/engineDetector.ts';
import type { LocalModels } from './engines/localModels.ts';
import { describeSaveProblem, type EventLog } from './eventLog.ts';
import type { FileInbox } from './fileInbox.ts';
import type { FolderPicker } from './folderWork/folderPicker.ts';
import type { PlanLimitBook } from './harnesses/planLimitBook.ts';
import type { LiveAnswers } from './liveAnswers.ts';
import type { LogoShelf } from './logoShelf.ts';
import type { ModelChooser } from './modelChooser.ts';
import { nameWordFile, writeWordFile } from './officeFiles/wordFile.ts';
import type { CommandResult, RequirementsFlow, TaskChoice } from './requirementsFlow.ts';
import { findSchemaProblem, type JsonSchema, type ObjectSchema } from './schema.ts';
import { redactSecrets } from './secrets.ts';
import { settingsSchema } from './settings.ts';
import type { SettingsEditor } from './settingsEditor.ts';
import type { SkillShelf } from './skills/skillShelf.ts';
import type { NocaKit } from './webWork/noca/nocaKit.ts';

const MAX_BODY_BYTES = 500_000;
const KEEP_ALIVE_MS = 25_000;
const MAX_TEXT_LENGTH = 100_000;
const MAX_PATH_LENGTH = 1000;
const MAX_FILE_NAME_LENGTH = 200;
const OTHER_SITES = ['cross-site', 'same-site'];
const NEW_FILE_PATH = '/api/files';
const FILE_PATH = /^\/api\/files\/([\w-]+)$/;
const WORD_FILE_PATH = /^\/api\/goals\/([\w-]+)\/word\/(\w+)$/;
const WORD_FILE_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const UNREAD_BY_PAGE: { [T in HarnessEvent['type']]?: (keyof EventDataByType[T])[] } = {
  'run.started': ['taskMessage', 'toolNames', 'instructionsHash'],
  'model.responded': ['message'],
  'tool.requested': ['input'],
  'tool.finished': ['resultText'],
};

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ts': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' http://ipc.localhost; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

type GoalCommand = {
  schema: ObjectSchema;
  run(goalId: string, body: unknown): CommandResult;
};

type WebReply = { status: number; body: unknown };

type AppCommand = {
  schema: ObjectSchema;
  run(body: unknown): WebReply | Promise<WebReply>;
};

export type WebParts = {
  sourceFolder: string;
  port: number;
  log: EventLog;
  liveAnswers: LiveAnswers;
  fileInbox: FileInbox;
  flow: RequirementsFlow;
  modelChooser: ModelChooser;
  engineDetector: EngineDetector;
  localModels: LocalModels;
  planLimitBook: PlanLimitBook;
  logoShelf: LogoShelf;
  settingsEditor: SettingsEditor;
  folderPicker: FolderPicker;
  webKit: NocaKit;
  skillShelf: SkillShelf;
  appKeeper: AppKeeper;
  readTeamInfo(): TeamInfo;
  readMainColourId(): MainColourId;
};

export function createWebServer(parts: WebParts): Server {
  const files = listServedFiles(parts.sourceFolder);
  const appCommands = createAppCommands(parts);
  const goalCommands = createGoalCommands(parts.flow);
  const allowedHosts = [`localhost:${parts.port}`, `127.0.0.1:${parts.port}`];

  return createServer((request, response) => {
    answerRequest(request, response).catch((error: unknown) => {
      console.error(error);
      if (response.headersSent) return response.end();
      const message = describeSaveProblem(error) ?? 'The app had an error.';
      return sendJson(response, 500, { message });
    });
  });

  async function answerRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!allowedHosts.includes(request.headers.host ?? '')) {
      return sendJson(response, 403, { message: 'Open the app through localhost.' });
    }
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (pathname.startsWith('/api/') && isFromAnotherSite(request)) {
      return sendJson(response, 403, { message: 'Only this app can do that.' });
    }
    if (request.method === 'GET') return answerRead(request, response, pathname);
    if (request.method !== 'POST') return sendJson(response, 405, { message: 'Not supported.' });

    const isFromThisApp = allowedHosts.some((host) => request.headers.origin === `http://${host}`);
    if (!isFromThisApp) return sendJson(response, 403, { message: 'Only this app can do that.' });
    return pathname === NEW_FILE_PATH
      ? takeFile(request, response)
      : answerCommand(request, response, pathname);
  }

  async function answerRead(
    request: IncomingMessage,
    response: ServerResponse,
    pathname: string,
  ): Promise<void> {
    if (pathname === '/api/events') return streamEvents(request, response, parts);
    if (pathname === '/api/team') return sendJson(response, 200, parts.readTeamInfo());
    if (pathname === '/api/settings') {
      return sendJson(response, 200, await parts.settingsEditor.readInfo());
    }
    if (pathname === '/api/engines') {
      return sendJson(response, 200, await parts.engineDetector.checkEngines());
    }
    if (pathname === '/api/local-models') {
      return sendJson(response, 200, await parts.localModels.listStates());
    }
    if (pathname === '/api/plan-limits') {
      return sendJson(response, 200, await parts.planLimitBook.readLimits());
    }
    if (pathname === '/api/apps') return sendJson(response, 200, await parts.appKeeper.readInfo());
    if (pathname === SIGN_IN_RETURN_PATH) {
      const { searchParams } = new URL(request.url ?? '/', 'http://localhost');
      const finished = await parts.appKeeper.finishSignIn(searchParams);
      return sendPageFile(response, '.html', writeSignInPage(finished));
    }
    if (pathname === '/api/web-kit') return sendJson(response, 200, parts.webKit.readState());
    if (WORD_FILE_PATH.test(pathname)) return sendWordFile(response, pathname);
    if (FILE_PATH.test(pathname)) return sendFileText(response, pathname);
    if (pathname === MAIN_COLOUR_STYLE_PATH) {
      return sendPageFile(response, '.css', writeMainColourStyle(parts.readMainColourId()));
    }
    const filePath = files.get(pathname) ?? parts.logoShelf.findFile(pathname);
    if (!filePath) return sendJson(response, 404, { message: 'Not found.' });
    sendPageFile(response, extname(filePath), readPageFile(filePath));
  }

  function readPageFile(filePath: string): string | Buffer {
    const content = readFileSync(filePath);
    if (extname(filePath) === '.ts') return stripTypeScriptTypes(content.toString('utf8'));
    return basename(filePath) === LOGO_FILE_NAME
      ? colourLogo(content.toString('utf8'), parts.readMainColourId())
      : content;
  }

  async function takeFile(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const name = readFileName(request);
    const bytes = await readBody(request, MAX_FILE_BYTES);
    if (name === '') return sendJson(response, 400, { message: 'The file has no usable name.' });
    if (!bytes) {
      const message = `${name} is too big. A file can have ${MAX_FILE_BYTES / 1_000_000} MB.`;
      return sendJson(response, 413, { message });
    }
    const added = await parts.fileInbox.addFile(name, bytes);
    return added.ok
      ? sendJson(response, 201, { file: added.file })
      : sendJson(response, 422, { message: added.message });
  }

  function sendFileText(response: ServerResponse, pathname: string): void {
    const [, fileId = ''] = FILE_PATH.exec(pathname) ?? [];
    const [file] = parts.log.readFiles([fileId]);
    return file
      ? sendJson(response, 200, { text: file.text })
      : sendJson(response, 404, { message: 'This file is not there anymore.' });
  }

  function sendWordFile(response: ServerResponse, pathname: string): void {
    const [, goalId = '', planTaskId = ''] = WORD_FILE_PATH.exec(pathname) ?? [];
    const document = parts.flow.findDocument(goalId, planTaskId);
    if (!document) return sendJson(response, 404, { message: 'There is no such document.' });
    const fileName = encodeURIComponent(nameWordFile(document.title));
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': WORD_FILE_TYPE,
      'Content-Disposition': `attachment; filename*=UTF-8''${fileName.replaceAll("'", '%27')}`,
    });
    response.end(writeWordFile(document, new Date()));
  }

  async function answerCommand(
    request: IncomingMessage,
    response: ServerResponse,
    pathname: string,
  ): Promise<void> {
    const body = await readJsonBody(request);
    if (!body.ok) return sendJson(response, 400, { message: body.message });

    const command = appCommands.get(pathname) ?? findGoalCommand(pathname);
    if (!command) return sendJson(response, 404, { message: 'Not found.' });
    const problem = findSchemaProblem(body.value, command.schema, 'request');
    if (problem) return sendJson(response, 400, { message: problem });
    const reply = await command.run(body.value);
    return sendJson(response, reply.status, reply.body);
  }

  function findGoalCommand(pathname: string): AppCommand | null {
    const [, goalId = '', commandName = ''] =
      /^\/api\/goals\/([\w-]+)\/([a-z]+)$/.exec(pathname) ?? [];
    const command = goalCommands.get(commandName);
    if (!command) return null;
    return { schema: command.schema, run: (body) => toWebReply(command.run(goalId, body)) };
  }
}

function toWebReply(result: CommandResult): WebReply {
  return result.ok
    ? { status: 200, body: {} }
    : { status: 409, body: { message: result.message } };
}

const ownerText = { type: 'string', maxLength: MAX_TEXT_LENGTH } as const;

const fileIds: JsonSchema = {
  type: 'array',
  maxItems: MAX_FILES_AT_ONCE,
  items: { type: 'string', minLength: 1, maxLength: 60 },
};

const newGoalSchema: ObjectSchema = {
  type: 'object',
  properties: {
    text: ownerText,
    project: { type: 'string', minLength: 1, maxLength: MAX_PROJECT_NAME_LENGTH },
    fileIds,
    chatId: { type: 'string', minLength: 1 },
  },
  required: ['text', 'project', 'fileIds'],
  additionalProperties: false,
};

const folderWorkSchema: ObjectSchema = {
  type: 'object',
  properties: {
    text: { ...ownerText, minLength: 1 },
    folder: { type: 'string', maxLength: MAX_PATH_LENGTH },
    modelId: { type: 'string', minLength: 1 },
  },
  required: ['text', 'folder', 'modelId'],
  additionalProperties: false,
};

const folderChoiceSchema: ObjectSchema = {
  type: 'object',
  properties: { startFolder: { type: 'string', maxLength: MAX_PATH_LENGTH } },
  required: ['startFolder'],
  additionalProperties: false,
};

const skillName = { type: 'string', minLength: 1, maxLength: MAX_SKILL_NAME_LENGTH } as const;

const skillChangesSchema: ObjectSchema = {
  type: 'object',
  properties: {
    drafts: {
      type: 'array',
      maxItems: MAX_OWN_SKILLS,
      items: {
        type: 'object',
        properties: {
          oldName: skillName,
          name: skillName,
          description: { type: 'string', minLength: 1, maxLength: MAX_SKILL_DESCRIPTION_LENGTH },
          instructions: { type: 'string', minLength: 1, maxLength: MAX_SKILL_INSTRUCTIONS_LENGTH },
        },
        required: ['name', 'description', 'instructions'],
        additionalProperties: false,
      },
    },
    removedNames: { type: 'array', maxItems: MAX_OWN_SKILLS, items: skillName },
  },
  required: ['drafts', 'removedNames'],
  additionalProperties: false,
};

const skillFolderSchema: ObjectSchema = {
  type: 'object',
  properties: { folder: { type: 'string', maxLength: MAX_PATH_LENGTH } },
  required: ['folder'],
  additionalProperties: false,
};

const appName = { type: 'string', minLength: 1, maxLength: 100 } as const;

const setupSourceSchema: ObjectSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', maxLength: MAX_APP_SETUP_LENGTH },
    words: {
      type: 'array',
      maxItems: 200,
      items: { type: 'string', maxLength: MAX_APP_SETUP_LENGTH },
    },
    folder: { type: 'string', maxLength: MAX_PATH_LENGTH },
  },
  required: [],
  additionalProperties: false,
};

const appNameSchema: ObjectSchema = {
  type: 'object',
  properties: { name: appName },
  required: ['name'],
  additionalProperties: false,
};

const appChangeSchema: ObjectSchema = {
  type: 'object',
  properties: {
    name: appName,
    isOn: { type: 'boolean' },
    toolUses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1 },
          use: { type: 'string', enum: ['ask', 'free', 'off'] },
        },
        required: ['name', 'use'],
        additionalProperties: false,
      },
    },
    signIn: appSignInSchema,
  },
  required: ['name'],
  additionalProperties: false,
};

const undoSchema: ObjectSchema = {
  type: 'object',
  properties: { changeId: { type: 'string', minLength: 1, maxLength: 60 } },
  required: ['changeId'],
  additionalProperties: false,
};

const webWorkSchema: ObjectSchema = {
  type: 'object',
  properties: {
    text: { ...ownerText, minLength: 1 },
    modelId: { type: 'string', minLength: 1 },
  },
  required: ['text', 'modelId'],
  additionalProperties: false,
};

const messageSchema: ObjectSchema = {
  type: 'object',
  properties: { text: { ...ownerText, minLength: 1 }, fileIds },
  required: ['text', 'fileIds'],
  additionalProperties: false,
};

const permissionSchema: ObjectSchema = {
  type: 'object',
  properties: {
    callId: { type: 'string', minLength: 1 },
    allowed: { type: 'boolean' },
    comment: ownerText,
    coversFileChanges: { type: 'boolean' },
    coversAppTool: { type: 'boolean' },
  },
  required: ['callId', 'allowed', 'comment', 'coversFileChanges', 'coversAppTool'],
  additionalProperties: false,
};

const chatSchema: ObjectSchema = {
  type: 'object',
  properties: {
    text: { ...ownerText, minLength: 1 },
    modelId: { type: 'string', minLength: 1 },
    fileIds,
  },
  required: ['text', 'modelId', 'fileIds'],
  additionalProperties: false,
};

const titleSchema: ObjectSchema = {
  type: 'object',
  properties: { title: { type: 'string', minLength: 1, maxLength: MAX_TITLE_LENGTH } },
  required: ['title'],
  additionalProperties: false,
};

const modelChoiceSchema: ObjectSchema = {
  type: 'object',
  properties: { modelId: { type: 'string', minLength: 1 } },
  required: ['modelId'],
  additionalProperties: false,
};

const connectionCheckSchema: ObjectSchema = {
  type: 'object',
  properties: { providerId: { type: 'string', minLength: 1 } },
  required: ['providerId'],
  additionalProperties: false,
};

const engineActionSchema: ObjectSchema = {
  type: 'object',
  properties: {
    engineId: { type: 'string', minLength: 1, maxLength: 40 },
    action: { type: 'string', enum: ['install', 'pause', 'stop', 'remove'] },
  },
  required: ['engineId', 'action'],
  additionalProperties: false,
};

const modelActionSchema: ObjectSchema = {
  type: 'object',
  properties: {
    engineId: { type: 'string', minLength: 1, maxLength: 40 },
    modelName: { type: 'string', minLength: 1, maxLength: 100 },
    action: { type: 'string', enum: ['install', 'pause', 'remove'] },
  },
  required: ['engineId', 'modelName', 'action'],
  additionalProperties: false,
};

const emptySchema: ObjectSchema = {
  type: 'object',
  properties: {},
  required: [],
  additionalProperties: false,
};

const answersSchema: ObjectSchema = {
  type: 'object',
  properties: {
    callId: { type: 'string', minLength: 1 },
    answers: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        properties: { question: ownerText, answer: ownerText },
        required: ['question', 'answer'],
        additionalProperties: false,
      },
    },
    comment: ownerText,
  },
  required: ['callId', 'answers', 'comment'],
  additionalProperties: false,
};

const taskId = { type: 'string', minLength: 1, maxLength: 10 } as const;

const workSchema: ObjectSchema = {
  type: 'object',
  properties: {
    planVersion: { type: 'integer' },
    doers: {
      type: 'array',
      maxItems: 15,
      items: {
        type: 'object',
        properties: {
          planTaskId: taskId,
          doer: { type: 'string', minLength: 1, maxLength: 60 },
        },
        required: ['planTaskId', 'doer'],
        additionalProperties: false,
      },
    },
  },
  required: ['planVersion', 'doers'],
  additionalProperties: false,
};

const deliverySchema: ObjectSchema = {
  type: 'object',
  properties: { planTaskId: taskId, text: ownerText },
  required: ['planTaskId', 'text'],
  additionalProperties: false,
};

const leaveOutSchema: ObjectSchema = {
  type: 'object',
  properties: { planTaskId: taskId },
  required: ['planTaskId'],
  additionalProperties: false,
};

const approvalSchema: ObjectSchema = {
  type: 'object',
  properties: {
    subject: { type: 'string', enum: ['requirements', 'plan', 'document', 'result'] },
    version: { type: 'integer' },
    approved: { type: 'boolean' },
    comment: ownerText,
    planTaskId: taskId,
  },
  required: ['subject', 'version', 'approved', 'comment'],
  additionalProperties: false,
};

function createAppCommands({
  flow,
  modelChooser,
  engineDetector,
  localModels,
  settingsEditor,
  folderPicker,
  webKit,
  skillShelf,
  appKeeper,
}: WebParts): Map<string, AppCommand> {
  return new Map<string, AppCommand>([
    [
      '/api/goals',
      {
        schema: newGoalSchema,
        run(body) {
          const { text, project, fileIds, chatId } = body as {
            text: string;
            project: string;
            fileIds: string[];
            chatId?: string;
          };
          const projectName = project.trim();
          if (projectName === '') {
            return { status: 400, body: { message: 'Give the project a name.' } };
          }
          const words = text.trim();
          if (words === '' && chatId === undefined) {
            return { status: 400, body: { message: 'Say what you want first.' } };
          }
          const started =
            chatId === undefined
              ? flow.createGoal(words, projectName, fileIds)
              : flow.createGoalFromChat(chatId, words, projectName, fileIds);
          return started.ok
            ? { status: 201, body: { goalId: started.goalId } }
            : { status: 409, body: { message: started.message } };
        },
      },
    ],
    [
      '/api/folder-work',
      {
        schema: folderWorkSchema,
        run(body) {
          const { text, folder, modelId } = body as {
            text: string;
            folder: string;
            modelId: string;
          };
          const started = flow.startFolderWork(text.trim(), folder, modelId);
          return started.ok
            ? { status: 201, body: { goalId: started.goalId } }
            : { status: 400, body: { message: started.message } };
        },
      },
    ],
    [
      '/api/web-work',
      {
        schema: webWorkSchema,
        run(body) {
          const { text, modelId } = body as { text: string; modelId: string };
          const started = flow.startWebWork(text.trim(), modelId);
          return started.ok
            ? { status: 201, body: { goalId: started.goalId } }
            : { status: 409, body: { message: started.message } };
        },
      },
    ],
    [
      '/api/chats',
      {
        schema: chatSchema,
        run(body) {
          const { text, modelId, fileIds } = body as {
            text: string;
            modelId: string;
            fileIds: string[];
          };
          const started = flow.startChat(text.trim(), modelId, fileIds);
          return started.ok
            ? { status: 201, body: { goalId: started.goalId } }
            : { status: 409, body: { message: started.message } };
        },
      },
    ],
    [
      '/api/web-kit-install',
      {
        schema: emptySchema,
        run() {
          webKit.installIfMissing();
          return { status: 200, body: webKit.readState() };
        },
      },
    ],
    [
      '/api/choose-folder',
      {
        schema: folderChoiceSchema,
        async run(body) {
          const { startFolder } = body as { startFolder: string };
          const chosen = await folderPicker.chooseFolder(startFolder);
          return chosen.ok
            ? { status: 200, body: { folder: chosen.folder } }
            : { status: 409, body: { message: chosen.message } };
        },
      },
    ],
    [
      '/api/skills',
      {
        schema: skillChangesSchema,
        run: (body) => toWebReply(skillShelf.save(body as SkillChanges)),
      },
    ],
    [
      '/api/skill-choices',
      {
        schema: skillFolderSchema,
        run(body) {
          const { folder } = body as { folder: string };
          return { status: 200, body: skillShelf.listChoices(folder) };
        },
      },
    ],
    [
      '/api/skill-folder',
      {
        schema: skillFolderSchema,
        async run(body) {
          const { folder } = body as { folder: string };
          const added = await skillShelf.addFrom(folder);
          return added.ok
            ? {
                status: 200,
                body: { addedNames: added.addedNames, problems: added.problems },
              }
            : { status: 409, body: { message: added.message } };
        },
      },
    ],
    [
      '/api/app-setups',
      {
        schema: setupSourceSchema,
        run: (body) => ({ status: 200, body: appKeeper.findSetups(body as SetupSource) }),
      },
    ],
    [
      '/api/app-connect',
      {
        schema: appSetupSchema,
        run: async (body) => toWebReply(await appKeeper.connect(body as AppSetup)),
      },
    ],
    [
      '/api/app-check',
      {
        schema: appNameSchema,
        async run(body) {
          const { name } = body as { name: string };
          return toWebReply(await appKeeper.check(name));
        },
      },
    ],
    [
      '/api/app-sign-in',
      {
        schema: appNameSchema,
        async run(body) {
          const { name } = body as { name: string };
          const started = await appKeeper.startSignIn(name);
          return started.ok
            ? { status: 200, body: { pageAddress: started.pageAddress } }
            : { status: 409, body: { message: started.message } };
        },
      },
    ],
    [
      '/api/app-sign-out',
      {
        schema: appNameSchema,
        async run(body) {
          const { name } = body as { name: string };
          return toWebReply(await appKeeper.signOut(name));
        },
      },
    ],
    [
      '/api/app-change',
      {
        schema: appChangeSchema,
        async run(body) {
          const { name, ...change } = body as { name: string } & AppChange;
          return toWebReply(await appKeeper.change(name, change));
        },
      },
    ],
    [
      '/api/app-remove',
      {
        schema: appNameSchema,
        async run(body) {
          const { name } = body as { name: string };
          return toWebReply(await appKeeper.remove(name));
        },
      },
    ],
    [
      '/api/settings',
      { schema: settingsSchema, run: (body) => toWebReply(settingsEditor.save(body as Settings)) },
    ],
    [
      '/api/lead-model',
      {
        schema: modelChoiceSchema,
        run(body) {
          const { modelId } = body as { modelId: string };
          return toWebReply(settingsEditor.saveLeadModel(modelId));
        },
      },
    ],
    [
      '/api/engine-action',
      {
        schema: engineActionSchema,
        async run(body) {
          const { engineId, action } = body as { engineId: string; action: EngineAction };
          return toWebReply(await engineDetector.run(engineId, action));
        },
      },
    ],
    [
      '/api/model-action',
      {
        schema: modelActionSchema,
        async run(body) {
          const { engineId, modelName, action } = body as {
            engineId: string;
            modelName: string;
            action: ModelAction;
          };
          return toWebReply(await engineDetector.runModelAction(engineId, modelName, action));
        },
      },
    ],
    [
      '/api/model-start',
      {
        schema: modelChoiceSchema,
        async run(body) {
          const { modelId } = body as { modelId: string };
          return toWebReply(await localModels.start(modelId));
        },
      },
    ],
    [
      '/api/model-stop',
      {
        schema: modelChoiceSchema,
        async run(body) {
          const { modelId } = body as { modelId: string };
          return toWebReply(await localModels.stop(modelId));
        },
      },
    ],
    [
      '/api/connection-check',
      {
        schema: connectionCheckSchema,
        async run(body) {
          const { providerId } = body as { providerId: string };
          const cheapest = modelChooser.findCheapestModel(providerId);
          return cheapest
            ? { status: 200, body: await checkConnection(cheapest) }
            : { status: 404, body: { message: 'The model list has no model from this provider.' } };
        },
      },
    ],
  ]);
}

function createGoalCommands(flow: RequirementsFlow): Map<string, GoalCommand> {
  return new Map<string, GoalCommand>([
    [
      'answer',
      {
        schema: answersSchema,
        run(goalId, body) {
          const { callId, answers, comment } = body as {
            callId: string;
            answers: Answer[];
            comment: string;
          };
          return flow.answerQuestions(goalId, callId, answers, comment);
        },
      },
    ],
    [
      'message',
      {
        schema: messageSchema,
        run(goalId, body) {
          const { text, fileIds } = body as { text: string; fileIds: string[] };
          return flow.sendMessage(goalId, text.trim(), fileIds);
        },
      },
    ],
    [
      'model',
      {
        schema: modelChoiceSchema,
        run(goalId, body) {
          const { modelId } = body as { modelId: string };
          return flow.chooseModel(goalId, modelId);
        },
      },
    ],
    [
      'rename',
      {
        schema: titleSchema,
        run(goalId, body) {
          const { title } = body as { title: string };
          return flow.renameChat(goalId, title);
        },
      },
    ],
    ['delete', { schema: emptySchema, run: (goalId) => flow.deleteChat(goalId) }],
    [
      'permission',
      {
        schema: permissionSchema,
        run(goalId, body) {
          const { callId, allowed, comment, coversFileChanges, coversAppTool } = body as {
            callId: string;
            allowed: boolean;
            comment: string;
            coversFileChanges: boolean;
            coversAppTool: boolean;
          };
          return flow.answerPermission(goalId, callId, allowed, comment, {
            fileChanges: coversFileChanges,
            appTool: coversAppTool,
          });
        },
      },
    ],
    [
      'undo',
      {
        schema: undoSchema,
        run(goalId, body) {
          const { changeId } = body as { changeId: string };
          return flow.undoFileChange(goalId, changeId);
        },
      },
    ],
    [
      'approval',
      {
        schema: approvalSchema,
        run(goalId, body) {
          const { subject, version, approved, comment, planTaskId } = body as {
            subject: ApprovalSubject;
            version: number;
            approved: boolean;
            comment: string;
            planTaskId?: string;
          };
          return flow.answerApproval(goalId, subject, version, approved, comment, planTaskId);
        },
      },
    ],
    [
      'work',
      {
        schema: workSchema,
        run(goalId, body) {
          const { planVersion, doers } = body as { planVersion: number; doers: TaskChoice[] };
          return flow.startWork(goalId, planVersion, doers);
        },
      },
    ],
    [
      'deliver',
      {
        schema: deliverySchema,
        run(goalId, body) {
          const { planTaskId, text } = body as { planTaskId: string; text: string };
          return flow.deliverOwnerTask(goalId, planTaskId, text);
        },
      },
    ],
    [
      'leaveout',
      {
        schema: leaveOutSchema,
        run(goalId, body) {
          const { planTaskId } = body as { planTaskId: string };
          return flow.leaveTaskOut(goalId, planTaskId);
        },
      },
    ],
    ['plan', { schema: emptySchema, run: (goalId) => flow.startPlan(goalId) }],
    ['stop', { schema: emptySchema, run: (goalId) => flow.stopGoal(goalId) }],
    ['resume', { schema: emptySchema, run: (goalId) => flow.resumeGoal(goalId) }],
    ['withdraw', { schema: emptySchema, run: (goalId) => flow.withdrawCorrection(goalId) }],
  ]);
}

function sendPageFile(
  response: ServerResponse,
  extension: string,
  content: string | Buffer,
): void {
  response.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': CONTENT_TYPES[extension] });
  response.end(content);
}

function isFromAnotherSite({ headers }: IncomingMessage): boolean {
  return OTHER_SITES.includes(String(headers['sec-fetch-site']));
}

function listServedFiles(sourceFolder: string): Map<string, string> {
  const files = ['web', 'shared'].flatMap((folder) =>
    readdirSync(join(sourceFolder, folder), { recursive: true, encoding: 'utf8' })
      .filter((name) => Object.hasOwn(CONTENT_TYPES, extname(name)))
      .map((name): [string, string] => [
        `/${folder}/${name.replaceAll('\\', '/')}`,
        join(sourceFolder, folder, name),
      ]),
  );
  return new Map([
    ...files,
    ['/', join(sourceFolder, 'web', 'index.html')],
    ['/office', join(sourceFolder, 'web', 'officePage.html')],
  ]);
}

function streamEvents(
  request: IncomingMessage,
  response: ServerResponse,
  { log, liveAnswers }: Pick<WebParts, 'log' | 'liveAnswers'>,
): void {
  const lastSeenSeq = Number(request.headers['last-event-id'] ?? 0) || 0;
  response.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream' });
  const send = (event: HarnessEvent) =>
    response.write(`id: ${event.seq}\ndata: ${JSON.stringify(leaveOutUnread(event))}\n\n`);
  for (const event of log.readAfter(lastSeenSeq)) send(event);
  const sendLiveAnswer = (answer: LiveAnswer) =>
    response.write(`event: liveAnswer\ndata: ${JSON.stringify(answer)}\n\n`);
  for (const answer of liveAnswers.listOpen()) sendLiveAnswer(answer);
  response.write('event: caughtUp\ndata: {}\n\n');
  const unsubscribe = log.subscribe(send);
  const unsubscribeAnswers = liveAnswers.subscribe(sendLiveAnswer);
  const keepAlive = setInterval(() => response.write(': still here\n\n'), KEEP_ALIVE_MS);
  request.on('close', () => {
    unsubscribe();
    unsubscribeAnswers();
    clearInterval(keepAlive);
  });
}

function leaveOutUnread(event: HarnessEvent): unknown {
  const unread: string[] = UNREAD_BY_PAGE[event.type] ?? [];
  const readFields = Object.entries(event.data).filter(([name]) => !unread.includes(name));
  return { ...event, data: Object.fromEntries(readFields) };
}

function readFileName({ headers }: IncomingMessage): string {
  try {
    const name = basename(decodeURIComponent(String(headers['x-file-name'] ?? '')));
    return name.replace(/\p{Cc}/gu, '').trim().slice(-MAX_FILE_NAME_LENGTH);
  } catch {
    return '';
  }
}

async function readBody(request: IncomingMessage, maxBytes: number): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let byteCount = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    byteCount += chunk.length;
    if (byteCount <= maxBytes) chunks.push(chunk);
  }
  return byteCount <= maxBytes ? Buffer.concat(chunks) : null;
}

async function readJsonBody(
  request: IncomingMessage,
): Promise<{ ok: true; value: unknown } | { ok: false; message: string }> {
  const bytes = await readBody(request, MAX_BODY_BYTES);
  if (!bytes) return { ok: false, message: 'The text is too long.' };
  try {
    return { ok: true, value: JSON.parse(bytes.toString('utf8')) };
  } catch {
    return { ok: false, message: 'The request is not valid JSON.' };
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(redactSecrets(JSON.stringify(body)));
}
