import type { TeamInfo } from '../shared/teamInfo.ts';

export type Reply<T> = { ok: true; value: T } | { ok: false; message: string };

export async function request<T = unknown>(path: string, body?: unknown): Promise<Reply<T>> {
  try {
    const response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    return response.ok ? { ok: true, value } : { ok: false, message: value.message };
  } catch {
    return { ok: false, message: 'The app did not answer. Check that it is still running.' };
  }
}

export async function fetchTeamInfo(): Promise<TeamInfo> {
  const response = await fetch('/api/team');
  return response.json();
}
