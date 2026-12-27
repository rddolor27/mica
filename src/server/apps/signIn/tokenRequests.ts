import type { JsonRecord } from '../../providers/shared/answerParts.ts';
import { hideSecret, redactSecrets } from '../../secrets.ts';
import { type AppFailure, failApp } from '../mcp/appChannel.ts';
import { fetchJson } from './jsonFetch.ts';

const FORM_TYPE = 'application/x-www-form-urlencoded';
const MAX_REASON_LENGTH = 300;
const SECRET_IN_FORM = 'client_secret_post';

export type SignInClient = { id: string; secret?: string; secretWay: 'form' | 'header' };

export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs?: number;
  scopes: string[];
};

export function chooseSecretWay(secretWays: string[]): SignInClient['secretWay'] {
  return secretWays.includes(SECRET_IN_FORM) ? 'form' : 'header';
}

export async function registerClient(
  place: string,
  clientName: string,
  returnAddress: string,
  signal: AbortSignal,
): Promise<{ ok: true; client: SignInClient } | AppFailure> {
  const answer = await fetchJson(
    place,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: clientName,
        application_type: 'native',
        redirect_uris: [returnAddress],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    },
    signal,
  );
  if (!answer.ok) return answer;
  const { client_id: id, client_secret: secret, token_endpoint_auth_method: way } = answer.body;
  if (!answer.isAccepted || typeof id !== 'string') {
    return failApp('refused', `It did not accept Mica. ${describeReason(answer.body, answer.status)}`);
  }
  const hasSecret = typeof secret === 'string' && way !== 'none';
  if (hasSecret) hideSecret(secret);
  return {
    ok: true,
    client: {
      id,
      ...(hasSecret && { secret }),
      secretWay: way === SECRET_IN_FORM ? 'form' : 'header',
    },
  };
}

export async function requestTokens(
  place: string,
  client: SignInClient,
  fields: Record<string, string>,
  signal: AbortSignal,
): Promise<{ ok: true; tokens: Tokens } | AppFailure> {
  const askedAtMs = Date.now();
  const answer = await postForm(place, client, fields, signal);
  if (!answer.ok) return answer;
  const { isAccepted, status, body } = answer;
  if (!isAccepted) {
    const isServerBusy = status >= 500 || status === 429;
    const reason = `The sign-in did not work. ${describeReason(body, status)}`;
    return failApp(isServerBusy ? 'lost' : 'needsSignIn', reason);
  }
  const { access_token: accessToken, token_type: type, refresh_token: refreshToken } = body;
  if (typeof accessToken !== 'string' || String(type).toLowerCase() !== 'bearer') {
    return failApp('refused', 'The sign-in gave an answer that Mica cannot use.');
  }
  hideSecret(accessToken);
  if (typeof refreshToken === 'string') hideSecret(refreshToken);
  const seconds = Number(body.expires_in);
  return {
    ok: true,
    tokens: {
      accessToken,
      ...(typeof refreshToken === 'string' && { refreshToken }),
      ...(seconds > 0 && { expiresAtMs: askedAtMs + seconds * 1000 }),
      scopes: typeof body.scope === 'string' ? body.scope.split(' ') : [],
    },
  };
}

export async function endTokens(
  place: string,
  client: SignInClient,
  { accessToken, refreshToken }: Tokens,
  signal: AbortSignal,
): Promise<void> {
  await postForm(place, client, { token: refreshToken ?? accessToken }, signal);
}

function postForm(
  place: string,
  { id, secret, secretWay }: SignInClient,
  fields: Record<string, string>,
  signal: AbortSignal,
) {
  const isInHeader = secret !== undefined && secretWay === 'header';
  const body = new URLSearchParams({
    ...fields,
    ...(!isInHeader && { client_id: id }),
    ...(secret !== undefined && !isInHeader && { client_secret: secret }),
  });
  const pair = [id, secret ?? ''].map(encodeURIComponent).join(':');
  return fetchJson(
    place,
    {
      method: 'POST',
      headers: {
        'content-type': FORM_TYPE,
        ...(isInHeader && { authorization: `Basic ${Buffer.from(pair).toString('base64')}` }),
      },
      body: body.toString(),
    },
    signal,
  );
}

function describeReason(
  { error, error_description: description }: JsonRecord,
  status: number,
): string {
  const reasons = [error, description].filter((text) => typeof text === 'string');
  return reasons.length === 0
    ? `It answered with error ${status}.`
    : `It answered: ${redactSecrets(reasons.join(', ')).slice(0, MAX_REASON_LENGTH)}`;
}
