import type { AppsInfo, FoundSetups } from '../shared/apps.ts';
import type { AttachedFile } from '../shared/attachedFiles.ts';
import type { TeamInfo } from '../shared/teamInfo.ts';

export type Reply<T> = { ok: true; value: T } | { ok: false; message: string };

export function request<T = unknown>(path: string, body?: unknown): Promise<Reply<T>> {
  return fetchReply(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const fetchApps = () => request<AppsInfo>('/api/apps');

export const findAppSetups = (source: { text: string } | { folder: string }) =>
  request<FoundSetups>('/api/app-setups', source);

export function sendFile(file: File): Promise<Reply<{ file: AttachedFile }>> {
  return fetchReply('/api/files', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
}

async function fetchReply<T>(path: string, options: RequestInit): Promise<Reply<T>> {
  try {
    const response = await fetch(path, options);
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
