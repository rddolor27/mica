import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { extname, join } from 'node:path';
import type { Answer } from '../shared/events.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';
import type { EventLog } from './eventLog.ts';
import type { CommandResult, RequirementsFlow } from './requirementsFlow.ts';
import { findSchemaProblem, type ObjectSchema } from './schema.ts';

const MAX_BODY_BYTES = 500_000;
const KEEP_ALIVE_MS = 25_000;
const MAX_TEXT_LENGTH = 100_000;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ts': 'text/javascript; charset=utf-8',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

type Command = {
  schema: ObjectSchema;
  run(goalId: string, body: unknown): CommandResult;
};

export type WebParts = {
  sourceFolder: string;
  port: number;
  log: EventLog;
  flow: RequirementsFlow;
  teamInfo: TeamInfo;
};

export function createWebServer(parts: WebParts): Server {
  const files = listServedFiles(parts.sourceFolder);
  const commands = createCommands(parts.flow);
  const allowedHosts = [`localhost:${parts.port}`, `127.0.0.1:${parts.port}`];

  return createServer((request, response) => {
    answerRequest(request, response).catch((error: unknown) => {
      console.error(error);
      if (!response.headersSent) sendJson(response, 500, { message: 'The app had an error.' });
      else response.end();
    });
  });

  async function answerRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!allowedHosts.includes(request.headers.host ?? '')) {
      return sendJson(response, 403, { message: 'Open the app through localhost.' });
    }
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (request.method === 'GET') return answerRead(request, response, pathname);
    if (request.method !== 'POST') return sendJson(response, 405, { message: 'Not supported.' });

    const isFromThisApp = allowedHosts.some((host) => request.headers.origin === `http://${host}`);
    if (!isFromThisApp) return sendJson(response, 403, { message: 'Only this app can do that.' });
    return answerCommand(request, response, pathname);
  }

  function answerRead(request: IncomingMessage, response: ServerResponse, pathname: string): void {
    if (pathname === '/api/events') return streamEvents(request, response, parts.log);
    if (pathname === '/api/team') return sendJson(response, 200, parts.teamInfo);
    const filePath = files.get(pathname);
    if (!filePath) return sendJson(response, 404, { message: 'Not found.' });
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': CONTENT_TYPES[extname(filePath)],
    });
    const source = readFileSync(filePath, 'utf8');
    response.end(extname(filePath) === '.ts' ? stripTypeScriptTypes(source) : source);
  }

  async function answerCommand(
    request: IncomingMessage,
    response: ServerResponse,
    pathname: string,
  ): Promise<void> {
    const body = await readJsonBody(request);
    if (!body.ok) return sendJson(response, 400, { message: body.message });

    if (pathname === '/api/goals') {
      const problem = findSchemaProblem(body.value, newGoalSchema, 'request');
      if (problem) return sendJson(response, 400, { message: problem });
      const { text } = body.value as { text: string };
      return sendJson(response, 201, { goalId: parts.flow.createGoal(text.trim()) });
    }

    const [, goalId = '', commandName = ''] =
      /^\/api\/goals\/([\w-]+)\/([a-z]+)$/.exec(pathname) ?? [];
    const command = commands.get(commandName);
    if (!command) return sendJson(response, 404, { message: 'Not found.' });
    const problem = findSchemaProblem(body.value, command.schema, 'request');
    if (problem) return sendJson(response, 400, { message: problem });
    const result = command.run(goalId, body.value);
    return result.ok
      ? sendJson(response, 200, {})
      : sendJson(response, 409, { message: result.message });
  }
}

const ownerText = { type: 'string', maxLength: MAX_TEXT_LENGTH } as const;

const newGoalSchema: ObjectSchema = {
  type: 'object',
  properties: { text: { ...ownerText, minLength: 1 } },
  required: ['text'],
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

const approvalSchema: ObjectSchema = {
  type: 'object',
  properties: {
    version: { type: 'integer' },
    approved: { type: 'boolean' },
    comment: ownerText,
  },
  required: ['version', 'approved', 'comment'],
  additionalProperties: false,
};

function createCommands(flow: RequirementsFlow): Map<string, Command> {
  return new Map<string, Command>([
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
      'approval',
      {
        schema: approvalSchema,
        run(goalId, body) {
          const { version, approved, comment } = body as {
            version: number;
            approved: boolean;
            comment: string;
          };
          return flow.answerApproval(goalId, version, approved, comment);
        },
      },
    ],
    ['stop', { schema: emptySchema, run: (goalId) => flow.stopGoal(goalId) }],
    ['resume', { schema: emptySchema, run: (goalId) => flow.resumeGoal(goalId) }],
  ]);
}

function listServedFiles(sourceFolder: string): Map<string, string> {
  const files = ['web', 'shared'].flatMap((folder) =>
    readdirSync(join(sourceFolder, folder)).map((name): [string, string] => [
      `/${folder}/${name}`,
      join(sourceFolder, folder, name),
    ]),
  );
  return new Map([...files, ['/', join(sourceFolder, 'web', 'index.html')]]);
}

function streamEvents(request: IncomingMessage, response: ServerResponse, log: EventLog): void {
  const lastSeenSeq = Number(request.headers['last-event-id'] ?? 0) || 0;
  response.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream' });
  const send = (event: { seq: number }) =>
    response.write(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`);
  for (const event of log.readAfter(lastSeenSeq)) send(event);
  response.write('event: caughtUp\ndata: {}\n\n');
  const unsubscribe = log.subscribe(send);
  const keepAlive = setInterval(() => response.write(': still here\n\n'), KEEP_ALIVE_MS);
  request.on('close', () => {
    unsubscribe();
    clearInterval(keepAlive);
  });
}

async function readJsonBody(
  request: IncomingMessage,
): Promise<{ ok: true; value: unknown } | { ok: false; message: string }> {
  const chunks: Buffer[] = [];
  let byteCount = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    byteCount += chunk.length;
    if (byteCount <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (byteCount > MAX_BODY_BYTES) return { ok: false, message: 'The text is too long.' };
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { ok: false, message: 'The request is not valid JSON.' };
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(body));
}
