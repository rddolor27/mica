import type { Answer } from '../shared/events.ts';
import { request } from './requests.ts';

export const createGoal = (text: string) => request<{ goalId: string }>('/api/goals', { text });

export const answerQuestions = (
  goalId: string,
  callId: string,
  answers: Answer[],
  comment: string,
) => request(`/api/goals/${goalId}/answer`, { callId, answers, comment });

export const answerApproval = (
  goalId: string,
  version: number,
  approved: boolean,
  comment: string,
) => request(`/api/goals/${goalId}/approval`, { version, approved, comment });

export const stopGoal = (goalId: string) => request(`/api/goals/${goalId}/stop`, {});

export const resumeGoal = (goalId: string) => request(`/api/goals/${goalId}/resume`, {});
