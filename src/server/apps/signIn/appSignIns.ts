import { createHash, randomBytes } from 'node:crypto';
import type {
  AppSetup,
  AppSignIn,
  AppSignInState,
  StartedSignIn,
} from '../../../shared/apps.ts';
import { readApiKey } from '../../secrets.ts';
import { nameClientSecret } from '../appKeys.ts';
import { type AppFailure, describeAbort, failApp } from '../mcp/appChannel.ts';
import {
  findOfferedScopes,
  findSignInPlaces,
  readHint,
  type SignInPlaces,
} from './signInPlaces.ts';
import type { SavedSignIn, SignInVault } from './signInVault.ts';
import {
  chooseSecretWay,
  endTokens,
  registerClient,
  requestTokens,
  type SignInClient,
  type Tokens,
} from './tokenRequests.ts';

const START_LIMIT_MS = 30_000;
const OFFER_LIMIT_MS = 10_000;
const RENEWAL_LIMIT_MS = 30_000;
const GOODBYE_LIMIT_MS = 5000;
const OWNER_LIMIT_MS = 600_000;
const RENEW_EARLY_MS = 60_000;
const STAY_SIGNED_IN = 'offline_access';

type WaitingSignIn = {
  appName: string;
  appUrl: string;
  places: SignInPlaces;
  client: SignInClient;
  scopes: string[];
  verifier: string;
  pageAddress: string;
  endsAtMs: number;
  isAnswered: boolean;
};

export type FinishedSignIn = { appName: string | null; problem: string | null };

export class AppSignIns {
  readonly #vault: SignInVault;
  readonly #returnAddress: string;
  readonly #clientName: string;
  readonly #hints = new Map<string, string>();
  readonly #offeredScopes = new Map<string, string[]>();
  readonly #needClientId = new Set<string>();
  readonly #waiting = new Map<string, WaitingSignIn>();
  readonly #renewals = new Map<string, Promise<AppFailure | null>>();

  constructor(vault: SignInVault, returnAddress: string, clientName: string) {
    this.#vault = vault;
    this.#returnAddress = returnAddress;
    this.#clientName = clientName;
  }

  readProblem(): Promise<string | null> {
    return this.#vault.readProblem();
  }

  async describe({ name, address }: AppSetup): Promise<AppSignIn> {
    const waiting = this.#findWaiting(name);
    const missingScopes = splitScopes(readHint(this.#hints.get(name) ?? '').scope) ?? [];
    const scopes = splitScopes(address?.signIn?.scopes) ?? this.#offeredScopes.get(name) ?? [];
    return {
      state: waiting ? 'waiting' : await this.#findState(name),
      pageAddress: waiting?.pageAddress ?? null,
      returnAddress: this.#returnAddress,
      secretName: nameClientSecret(name),
      scopes: [...new Set([...scopes, ...missingScopes])],
    };
  }

  noteRefusal(appName: string, hint: string): void {
    this.#hints.set(appName, hint);
  }

  async lookForOffer(appName: string, appUrl: string): Promise<void> {
    if (await this.#vault.find(appName)) return;
    const scopes = await findOfferedScopes(appUrl, AbortSignal.timeout(OFFER_LIMIT_MS));
    if (scopes === null) this.#offeredScopes.delete(appName);
    else this.#offeredScopes.set(appName, scopes);
  }

  forgetMissingClient(appName: string): void {
    this.#needClientId.delete(appName);
  }

  async start(
    { name, address }: AppSetup,
    appUrl: string,
  ): Promise<({ ok: true } & StartedSignIn) | AppFailure> {
    const signal = AbortSignal.timeout(START_LIMIT_MS);
    const hint = this.#hints.get(name) ?? '';
    const places = await findSignInPlaces(appUrl, hint, signal);
    if (!places.ok) return places;
    const found = await this.#findClient(name, address?.signIn?.clientId, places, signal);
    if (!found.ok) return found;
    const { client } = found;
    if (client === null) {
      this.#needClientId.add(name);
      if (!this.#offeredScopes.has(name)) this.#offeredScopes.set(name, places.scopes);
      return { ok: true, pageAddress: null };
    }
    const saved = await this.#vault.find(name);
    const scopes = chooseScopes(places, address?.signIn?.scopes, hint, saved?.tokens.scopes ?? []);
    const [verifier, state] = [createRandomText(), createRandomText()];
    const pageAddress = this.#writePageAddress(places, client, scopes, verifier, state);
    this.stopWaiting(name);
    this.#waiting.set(state, {
      appName: name,
      appUrl,
      places,
      client,
      scopes,
      verifier,
      pageAddress,
      endsAtMs: Date.now() + OWNER_LIMIT_MS,
      isAnswered: false,
    });
    return { ok: true, pageAddress };
  }

  async finish(answer: URLSearchParams): Promise<FinishedSignIn> {
    const waiting = this.#waiting.get(answer.get('state') ?? '');
    if (!waiting || waiting.isAnswered || waiting.endsAtMs < Date.now()) {
      return { appName: null, problem: 'This sign-in is not open anymore. Start it again in Mica.' };
    }
    waiting.isAnswered = true;
    const { appName, appUrl, places, client, scopes, verifier } = waiting;
    const code = readCode(answer, places);
    if (!code.ok) return { appName, problem: code.message };
    const { resource, tokenPlace, endingPlace } = places;
    const received = await requestTokens(
      tokenPlace,
      client,
      {
        grant_type: 'authorization_code',
        code: code.code,
        redirect_uri: this.#returnAddress,
        code_verifier: verifier,
        resource,
      },
      AbortSignal.timeout(START_LIMIT_MS),
    );
    if (!received.ok) return { appName, problem: received.message };
    const { tokens } = received;
    await this.#vault.keep({
      appName,
      appUrl,
      resource,
      tokenPlace,
      ...(endingPlace !== undefined && { endingPlace }),
      client,
      tokens: { ...tokens, scopes: tokens.scopes.length > 0 ? tokens.scopes : scopes },
    });
    this.#hints.delete(appName);
    return { appName, problem: null };
  }

  async readToken(
    appName: string,
    appUrl: string,
    signal: AbortSignal,
  ): Promise<{ ok: true; token: string | null } | AppFailure> {
    const saved = await this.#findFor(appName, appUrl);
    const failure = saved && mustRenew(saved.tokens) ? await this.#renew(saved) : null;
    if (failure) return failure;
    if (signal.aborted) return describeAbort(signal);
    const current = await this.#findFor(appName, appUrl);
    return { ok: true, token: current?.tokens.accessToken ?? null };
  }

  async renewAfter(
    refusal: AppFailure,
    appName: string,
    appUrl: string,
  ): Promise<AppFailure | null> {
    const saved = await this.#findFor(appName, appUrl);
    if (saved?.tokens.refreshToken === undefined) return refusal;
    const failure = await this.#renew(saved);
    return failure?.kind === 'needsSignIn' ? refusal : failure;
  }

  stopWaiting(appName: string): boolean {
    const states = [...this.#waiting]
      .filter(([, waiting]) => waiting.appName === appName)
      .map(([state]) => state);
    for (const state of states) this.#waiting.delete(state);
    return states.length > 0;
  }

  async signOut(appName: string): Promise<void> {
    this.stopWaiting(appName);
    this.#hints.delete(appName);
    this.#offeredScopes.delete(appName);
    this.#needClientId.delete(appName);
    const saved = await this.#vault.find(appName);
    if (!saved) return;
    const { endingPlace, client, tokens } = saved;
    await this.#vault.forget(appName);
    if (endingPlace !== undefined) {
      await endTokens(endingPlace, client, tokens, AbortSignal.timeout(GOODBYE_LIMIT_MS));
    }
  }

  async #findState(appName: string): Promise<AppSignInState> {
    if (this.#needClientId.has(appName)) return 'needsClientId';
    if (this.#hints.has(appName)) return 'needed';
    if (await this.#vault.find(appName)) return 'signedIn';
    return this.#offeredScopes.has(appName) ? 'offered' : 'notNeeded';
  }

  async #findFor(appName: string, appUrl: string): Promise<SavedSignIn | undefined> {
    const saved = await this.#vault.find(appName);
    return saved?.appUrl === appUrl ? saved : undefined;
  }

  async #findClient(
    appName: string,
    ownId: string | undefined,
    { registrationPlace, secretWays }: SignInPlaces,
    signal: AbortSignal,
  ): Promise<{ ok: true; client: SignInClient | null } | AppFailure> {
    if (ownId !== undefined) {
      const secret = readApiKey(nameClientSecret(appName));
      const secretWay = chooseSecretWay(secretWays);
      return { ok: true, client: { id: ownId, ...(secret !== null && { secret }), secretWay } };
    }
    return registrationPlace === undefined
      ? { ok: true, client: null }
      : registerClient(registrationPlace, this.#clientName, this.#returnAddress, signal);
  }

  #writePageAddress(
    { signInPage, resource }: SignInPlaces,
    client: SignInClient,
    scopes: string[],
    verifier: string,
    state: string,
  ): string {
    const page = new URL(signInPage);
    const values = {
      response_type: 'code',
      client_id: client.id,
      redirect_uri: this.#returnAddress,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      state,
      resource,
      ...(scopes.length > 0 && { scope: scopes.join(' ') }),
      ...(scopes.includes(STAY_SIGNED_IN) ? { prompt: 'consent' } : { access_type: 'offline' }),
    };
    for (const [name, value] of Object.entries(values)) page.searchParams.set(name, value);
    return page.href;
  }

  #findWaiting(appName: string): WaitingSignIn | undefined {
    return [...this.#waiting.values()].find(
      (waiting) => waiting.appName === appName && waiting.endsAtMs > Date.now(),
    );
  }

  #renew(saved: SavedSignIn): Promise<AppFailure | null> {
    const { appName } = saved;
    const running = this.#renewals.get(appName);
    if (running) return running;
    const renewal = this.#requestRenewal(saved).finally(() => this.#renewals.delete(appName));
    this.#renewals.set(appName, renewal);
    return renewal;
  }

  async #requestRenewal(saved: SavedSignIn): Promise<AppFailure | null> {
    const { appName, tokenPlace, client, resource, tokens: old } = saved;
    const received = await requestTokens(
      tokenPlace,
      client,
      { grant_type: 'refresh_token', refresh_token: old.refreshToken ?? '', resource },
      AbortSignal.timeout(RENEWAL_LIMIT_MS),
    );
    if (!received.ok) {
      if (received.kind === 'needsSignIn') this.noteRefusal(appName, '');
      return received;
    }
    const { tokens } = received;
    const current = await this.#vault.find(appName);
    if (!current) return failApp('needsSignIn', 'You signed out.');
    if (current !== saved) return null;
    await this.#vault.keep({
      ...saved,
      tokens: {
        refreshToken: old.refreshToken,
        ...tokens,
        scopes: tokens.scopes.length > 0 ? tokens.scopes : old.scopes,
      },
    });
    return null;
  }
}

function mustRenew({ expiresAtMs = Infinity, refreshToken }: Tokens): boolean {
  return refreshToken !== undefined && expiresAtMs - RENEW_EARLY_MS < Date.now();
}

function chooseScopes(
  { scopes: appScopes, serverScopes }: SignInPlaces,
  ownScopes: string | undefined,
  hint: string,
  savedScopes: string[],
): string[] {
  const hinted = splitScopes(readHint(hint).scope);
  const wanted = splitScopes(ownScopes) ?? (hinted ? [...savedScopes, ...hinted] : appScopes);
  const canStay = serverScopes.includes(STAY_SIGNED_IN);
  return [...new Set([...wanted, ...(canStay ? [STAY_SIGNED_IN] : [])])];
}

function splitScopes(scopes: string | undefined): string[] | null {
  return scopes?.trim() ? scopes.trim().split(/\s+/) : null;
}

function readCode(
  answer: URLSearchParams,
  { issuer, namesIssuer }: SignInPlaces,
): { ok: true; code: string } | AppFailure {
  const answeredBy = answer.get('iss');
  if (answeredBy === null ? namesIssuer : answeredBy !== issuer) {
    return failApp('refused', 'The answer came from another sign-in page, so Mica stopped.');
  }
  const error = answer.get('error');
  if (error === 'access_denied') return failApp('refused', 'You said no on the sign-in page.');
  if (error !== null) return failApp('refused', `The sign-in page answered: ${error.slice(0, 100)}.`);
  const code = answer.get('code');
  return code ? { ok: true, code } : failApp('refused', 'The sign-in page gave no code.');
}

function createRandomText(): string {
  return randomBytes(32).toString('base64url');
}
