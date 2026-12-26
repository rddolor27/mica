import type { AppChange, AppSetup, StartedSignIn } from '../../shared/apps.ts';
import type { EngineAction, EngineInfo, ModelAction } from '../../shared/engines.ts';
import type { ConnectionCheck, Settings, SettingsInfo } from '../../shared/settings.ts';
import type { AddedSkills, SkillChanges } from '../../shared/skills.ts';
import type { WebKitState } from '../../shared/webKit.ts';
import { request } from '../requests.ts';

export const fetchSettings = () => request<SettingsInfo>('/api/settings');

export const saveSettings = (settings: Settings) => request('/api/settings', settings);

export const saveSkills = (changes: SkillChanges) => request('/api/skills', changes);

export const addSkillFolder = (folder: string) =>
  request<AddedSkills>('/api/skill-folder', { folder });

export const connectApp = (setup: AppSetup) => request('/api/app-connect', setup);

export const checkApp = (name: string) => request('/api/app-check', { name });

export const changeApp = (name: string, change: AppChange) =>
  request('/api/app-change', { name, ...change });

export const removeApp = (name: string) => request('/api/app-remove', { name });

export const startAppSignIn = (name: string) =>
  request<StartedSignIn>('/api/app-sign-in', { name });

export const signOutOfApp = (name: string) => request('/api/app-sign-out', { name });

export const saveLeadModel = (modelId: string) => request('/api/lead-model', { modelId });

export const fetchEngines = () => request<EngineInfo[]>('/api/engines');

export const requestEngineAction = (engineId: string, action: EngineAction) =>
  request('/api/engine-action', { engineId, action });

export const requestModelAction = (engineId: string, modelName: string, action: ModelAction) =>
  request('/api/model-action', { engineId, modelName, action });

export const fetchWebKit = () => request<WebKitState>('/api/web-kit');

export const installWebKit = () => request('/api/web-kit-install', {});

export const requestConnectionCheck = (providerId: string) =>
  request<ConnectionCheck>('/api/connection-check', { providerId });
