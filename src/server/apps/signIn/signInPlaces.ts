import type { JsonRecord } from '../../providers/shared/answerParts.ts';
import { isLoopbackHost } from '../../webWork/publicAddress.ts';
import { type AppFailure, failApp } from '../mcp/appChannel.ts';
import { fetchJson } from './jsonFetch.ts';

const HINT_PART = /([a-z_]+)=(?:"((?:[^"\\]|\\.)*)"|([^\s,"]+))/gi;
const RESOURCE_FACTS = '/.well-known/oauth-protected-resource';
const SERVER_FACTS = '/.well-known/oauth-authorization-server';
const OPENID_FACTS = '/.well-known/openid-configuration';
const PROOF_WAY = 'S256';

export type SignInPlaces = {
  resource: string;
  issuer: string;
  signInPage: string;
  tokenPlace: string;
  registrationPlace?: string;
  endingPlace?: string;
  namesIssuer: boolean;
  scopes: string[];
  serverScopes: string[];
  secretWays: string[];
};

type ResourceFacts = {
  ok: true;
  resource: string;
  issuer: string;
  scopes: string[];
  isStated: boolean;
};

export function readHint(hint: string): Record<string, string> {
  return Object.fromEntries(
    [...hint.matchAll(HINT_PART)].map(([, name = '', quoted, plain]) => [
      name.toLowerCase(),
      quoted?.replace(/\\(.)/g, '$1') ?? plain ?? '',
    ]),
  );
}

export async function findOfferedScopes(
  appUrl: string,
  signal: AbortSignal,
): Promise<string[] | null> {
  const facts = await readResourceFacts(new URL(appUrl), '', signal);
  return facts.ok && facts.isStated ? facts.scopes : null;
}

export async function findSignInPlaces(
  appUrl: string,
  hint: string,
  signal: AbortSignal,
): Promise<({ ok: true } & SignInPlaces) | AppFailure> {
  const facts = await readResourceFacts(new URL(appUrl), hint, signal);
  if (!facts.ok) return facts;
  for (const address of listServerFactPlaces(new URL(facts.issuer))) {
    const answer = await fetchJson(address, {}, signal);
    if (!answer.ok) return answer;
    const { isAccepted, body } = answer;
    if (isAccepted && body.token_endpoint !== undefined) return readPlaces(appUrl, facts, body);
  }
  return failApp(
    'refused',
    "It needs a sign-in, but it doesn't say where. Look on its website for a key, and connect it with that.",
  );
}

async function readResourceFacts(
  appUrl: URL,
  hint: string,
  signal: AbortSignal,
): Promise<ResourceFacts | AppFailure> {
  const path = appUrl.pathname.replace(/\/$/, '');
  const addresses = [
    readHint(hint).resource_metadata ?? '',
    `${appUrl.origin}${RESOURCE_FACTS}${path}`,
    `${appUrl.origin}${RESOURCE_FACTS}`,
  ];
  for (const address of new Set(addresses.filter((place) => canVisit(place, appUrl)))) {
    const answer = await fetchJson(address, {}, signal);
    if (!answer.ok) return answer;
    const [issuer] = listTexts(answer.body.authorization_servers);
    if (!answer.isAccepted || issuer === undefined) continue;
    const { resource = appUrl.href, scopes_supported: scopes } = answer.body;
    if (typeof resource !== 'string' || !belongsTo(appUrl, resource) || !canVisit(issuer, appUrl)) {
      return failApp('refused', 'It sends you to a sign-in for another address, so Mica stopped.');
    }
    return { ok: true, resource, issuer, scopes: listTexts(scopes), isStated: true };
  }
  return { ok: true, resource: appUrl.href, issuer: appUrl.origin, scopes: [], isStated: false };
}

function listServerFactPlaces({ origin, pathname }: URL): string[] {
  const path = pathname.replace(/\/$/, '');
  return path === ''
    ? [`${origin}${SERVER_FACTS}`, `${origin}${OPENID_FACTS}`]
    : [
        `${origin}${SERVER_FACTS}${path}`,
        `${origin}${OPENID_FACTS}${path}`,
        `${origin}${path}${OPENID_FACTS}`,
      ];
}

function readPlaces(
  appUrl: string,
  facts: ResourceFacts,
  server: JsonRecord,
): ({ ok: true } & SignInPlaces) | AppFailure {
  const issuer = String(server.issuer ?? facts.issuer);
  if (facts.isStated && withoutEndSlash(issuer) !== withoutEndSlash(facts.issuer)) {
    return failApp('refused', 'Its sign-in gives another name than the app does, so Mica stopped.');
  }
  if (!listTexts(server.code_challenge_methods_supported).includes(PROOF_WAY)) {
    return failApp('refused', 'Its sign-in is not safe enough: it has no PKCE. So Mica stopped.');
  }
  const [signInPage, tokenPlace, registrationPlace, endingPlace] = [
    server.authorization_endpoint,
    server.token_endpoint,
    server.registration_endpoint,
    server.revocation_endpoint,
  ].map((place) => (canVisit(place, new URL(appUrl)) ? place : undefined));
  if (!signInPage || !tokenPlace) {
    return failApp('refused', 'Its sign-in has an address that Mica may not open.');
  }
  return {
    ok: true,
    resource: facts.resource,
    issuer,
    signInPage,
    tokenPlace,
    ...(registrationPlace !== undefined && { registrationPlace }),
    ...(endingPlace !== undefined && { endingPlace }),
    namesIssuer: server.authorization_response_iss_parameter_supported === true,
    scopes: facts.scopes,
    serverScopes: listTexts(server.scopes_supported),
    secretWays: listTexts(server.token_endpoint_auth_methods_supported),
  };
}

function canVisit(address: unknown, appUrl: URL): address is string {
  const url = typeof address === 'string' ? URL.parse(address) : null;
  if (!url || url.username !== '' || url.password !== '') return false;
  if (!isLoopbackHost(url.hostname)) return url.protocol === 'https:';
  return isLoopbackHost(appUrl.hostname) && ['https:', 'http:'].includes(url.protocol);
}

function belongsTo(appUrl: URL, resource: string): boolean {
  const place = URL.parse(resource);
  if (place?.origin !== appUrl.origin) return false;
  return `${appUrl.pathname}/`.startsWith(`${withoutEndSlash(place.pathname)}/`);
}

function withoutEndSlash(text: string): string {
  return text.replace(/\/$/, '');
}

function listTexts(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}
