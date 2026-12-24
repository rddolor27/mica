import type { EngineAction, EngineInfo } from '../../shared/engines.ts';
import type { ConnectionCheck, Settings, SettingsInfo } from '../../shared/settings.ts';
import { request } from '../requests.ts';

export const fetchSettings = () => request<SettingsInfo>('/api/settings');

export const saveSettings = (settings: Settings) => request('/api/settings', settings);

export const saveLeadModel = (modelId: string) => request('/api/lead-model', { modelId });

export const fetchEngines = () => request<EngineInfo[]>('/api/engines');

export const requestEngineAction = (engineId: string, action: EngineAction) =>
  request('/api/engine-action', { engineId, action });

export const requestConnectionCheck = (providerId: string) =>
  request<ConnectionCheck>('/api/connection-check', { providerId });
