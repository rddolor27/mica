import type { Answer, ApprovalSubject, TaskDoer } from '../shared/events.ts';
import { request } from './requests.ts';

export const createGoal = (
  text: string,
  project: string,
  fileIds: string[],
  chatId: string | undefined,
) => request<{ goalId: string }>('/api/goals', { text, project, fileIds, chatId });

export const startFolderWork = (text: string, folder: string, modelId: string) =>
  request<{ goalId: string }>('/api/folder-work', { text, folder, modelId });

export const startWebWork = (text: string, modelId: string) =>
  request<{ goalId: string }>('/api/web-work', { text, modelId });

export const startChat = (text: string, modelId: string, fileIds: string[]) =>
  request<{ goalId: string }>('/api/chats', { text, modelId, fileIds });

export const chooseModel = (goalId: string, modelId: string) =>
  request(`/api/goals/${goalId}/model`, { modelId });

export const renameChat = (goalId: string, title: string) =>
  request(`/api/goals/${goalId}/rename`, { title });

export const deleteChat = (goalId: string) => request(`/api/goals/${goalId}/delete`, {});

export const chooseFolder = (startFolder: string) =>
  request<{ folder: string | null }>('/api/choose-folder', { startFolder });

export const undoFileChange = (goalId: string, changeId: string) =>
  request(`/api/goals/${goalId}/undo`, { changeId });

export const sendMessage = (goalId: string, text: string, fileIds: string[] = []) =>
  request(`/api/goals/${goalId}/message`, { text, fileIds });

export const answerPermission = (
  goalId: string,
  callId: string,
  allowed: boolean,
  comment: string,
  covers: { fileChanges?: boolean; appTool?: boolean } = {},
) =>
  request(`/api/goals/${goalId}/permission`, {
    callId,
    allowed,
    comment,
    coversFileChanges: covers.fileChanges ?? false,
    coversAppTool: covers.appTool ?? false,
  });

export const answerQuestions = (
  goalId: string,
  callId: string,
  answers: Answer[],
  comment: string,
) => request(`/api/goals/${goalId}/answer`, { callId, answers, comment });

export const answerApproval = (
  goalId: string,
  subject: ApprovalSubject,
  version: number,
  approved: boolean,
  comment: string,
  planTaskId?: string,
) =>
  request(`/api/goals/${goalId}/approval`, {
    subject,
    version,
    approved,
    comment,
    planTaskId,
  });

export const startPlan = (goalId: string) => request(`/api/goals/${goalId}/plan`, {});

export const startWork = (
  goalId: string,
  planVersion: number,
  doers: Record<string, TaskDoer>,
) =>
  request(`/api/goals/${goalId}/work`, {
    planVersion,
    doers: Object.entries(doers).map(([planTaskId, doer]) => ({ planTaskId, doer })),
  });

export const deliverOwnerTask = (goalId: string, planTaskId: string, text: string) =>
  request(`/api/goals/${goalId}/deliver`, { planTaskId, text });

export const leaveTaskOut = (goalId: string, planTaskId: string) =>
  request(`/api/goals/${goalId}/leaveout`, { planTaskId });

export const stopGoal = (goalId: string) => request(`/api/goals/${goalId}/stop`, {});

export const resumeGoal = (goalId: string) => request(`/api/goals/${goalId}/resume`, {});

export const withdrawCorrection = (goalId: string) =>
  request(`/api/goals/${goalId}/withdraw`, {});
