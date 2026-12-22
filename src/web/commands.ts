import type { Answer } from '../shared/events.ts';

type Reply<T> = { ok: true; value: T } | { ok: false; message: string };

export const createGoal = (text: string) => post<{ goalId: string }>('/api/goals', { text });

export const answerQuestions = (
  goalId: string,
  callId: string,
  answers: Answer[],
  comment: string,
) => post(`/api/goals/${goalId}/answer`, { callId, answers, comment });

export const answerApproval = (
  goalId: string,
  version: number,
  approved: boolean,
  comment: string,
) => post(`/api/goals/${goalId}/approval`, { version, approved, comment });

export const stopGoal = (goalId: string) => post(`/api/goals/${goalId}/stop`, {});

export const resumeGoal = (goalId: string) => post(`/api/goals/${goalId}/resume`, {});

async function post<T = unknown>(path: string, body: unknown): Promise<Reply<T>> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const value = await response.json();
    return response.ok ? { ok: true, value } : { ok: false, message: value.message };
  } catch {
    return { ok: false, message: 'The app did not answer. Check that it is still running.' };
  }
}
