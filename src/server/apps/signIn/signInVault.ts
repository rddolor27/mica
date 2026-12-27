import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { parseJson } from '../../providers/shared/answerParts.ts';
import { findSchemaProblem, type JsonSchema } from '../../schema.ts';
import { hideSecret } from '../../secrets.ts';
import { lockText, unlockText } from './textLock.ts';
import type { SignInClient, Tokens } from './tokenRequests.ts';

export type SavedSignIn = {
  appName: string;
  appUrl: string;
  resource: string;
  tokenPlace: string;
  endingPlace?: string;
  client: SignInClient;
  tokens: Tokens;
};

const text: JsonSchema = { type: 'string' };

const signInListSchema: JsonSchema = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      appName: text,
      appUrl: text,
      resource: text,
      tokenPlace: text,
      endingPlace: text,
      client: {
        type: 'object',
        properties: {
          id: text,
          secret: text,
          secretWay: { type: 'string', enum: ['form', 'header'] },
        },
        required: ['id', 'secretWay'],
        additionalProperties: false,
      },
      tokens: {
        type: 'object',
        properties: {
          accessToken: text,
          refreshToken: text,
          expiresAtMs: { type: 'number' },
          scopes: { type: 'array', items: text },
        },
        required: ['accessToken', 'scopes'],
        additionalProperties: false,
      },
    },
    required: ['appName', 'appUrl', 'resource', 'tokenPlace', 'client', 'tokens'],
    additionalProperties: false,
  },
};

export class SignInVault {
  readonly #filePath: string;
  readonly #loading: Promise<void>;
  readonly #signIns = new Map<string, SavedSignIn>();
  #lastSave: Promise<void> = Promise.resolve();
  #problem: string | null = null;

  constructor(filePath: string) {
    this.#filePath = filePath;
    this.#loading = this.#load();
  }

  async readProblem(): Promise<string | null> {
    await this.#loading;
    return this.#problem;
  }

  async find(appName: string): Promise<SavedSignIn | undefined> {
    await this.#loading;
    return this.#signIns.get(appName);
  }

  async keep(signIn: SavedSignIn): Promise<void> {
    await this.#loading;
    this.#signIns.set(signIn.appName, signIn);
    await this.#save();
  }

  async forget(appName: string): Promise<void> {
    await this.#loading;
    if (this.#signIns.delete(appName)) await this.#save();
  }

  async #load(): Promise<void> {
    if (!existsSync(this.#filePath)) return;
    const problem = await this.#readFile().catch(describeError);
    if (problem !== null) {
      this.#problem = `Mica can't open your saved sign-ins, so you have to sign in to your apps again. ${problem}`;
    }
  }

  async #readFile(): Promise<string | null> {
    const unlocked = await unlockText(readFileSync(this.#filePath, 'utf8').trim());
    if (!unlocked.ok) return unlocked.message;
    const signIns = parseJson(unlocked.text);
    const problem = findSchemaProblem(signIns, signInListSchema, 'signIns');
    if (problem) return problem;
    for (const signIn of signIns as SavedSignIn[]) {
      const { client, tokens } = signIn;
      for (const secret of [client.secret, tokens.accessToken, tokens.refreshToken]) {
        if (secret !== undefined) hideSecret(secret);
      }
      this.#signIns.set(signIn.appName, signIn);
    }
    return null;
  }

  #save(): Promise<void> {
    this.#lastSave = this.#lastSave.then(() => this.#writeFile());
    return this.#lastSave;
  }

  async #writeFile(): Promise<void> {
    const signIns = [...this.#signIns.values()];
    if (signIns.length === 0) {
      rmSync(this.#filePath, { force: true });
      this.#problem = null;
      return;
    }
    const locked = await lockText(JSON.stringify(signIns));
    if (!locked.ok) return this.#noteSaveProblem(locked.message);
    try {
      writeFileSync(`${this.#filePath}.new`, locked.text);
      renameSync(`${this.#filePath}.new`, this.#filePath);
      this.#problem = null;
    } catch (error) {
      this.#noteSaveProblem(describeError(error));
    }
  }

  #noteSaveProblem(reason: string): void {
    this.#problem = `Your sign-ins work until you close Mica. Mica can't save them, so you have to sign in again after that. ${reason}`;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
