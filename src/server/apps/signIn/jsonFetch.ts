import { isRecord, type JsonRecord, parseJson } from '../../providers/shared/answerParts.ts';
import { type AppFailure, describeAbort } from '../mcp/appChannel.ts';
import { describeLostConnection, readText } from '../mcp/webAnswer.ts';

type JsonAnswer = { ok: true; isAccepted: boolean; status: number; body: JsonRecord };

export async function fetchJson(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string },
  signal: AbortSignal,
): Promise<JsonAnswer | AppFailure> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: { accept: 'application/json', ...options.headers },
      redirect: 'manual',
      signal,
    });
    const body = parseJson(await readText(response));
    return {
      ok: true,
      isAccepted: response.ok,
      status: response.status,
      body: isRecord(body) ? body : {},
    };
  } catch (error) {
    return signal.aborted ? describeAbort(signal) : describeLostConnection(error);
  }
}
