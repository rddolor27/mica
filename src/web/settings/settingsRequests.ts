import type { EngineAction, EngineInfo, ModelAction } from '../../shared/engines.ts';
import type { SampleState } from '../../shared/sampleCompany.ts';
import type { ConnectionCheck, Settings, SettingsInfo } from '../../shared/settings.ts';
import type { WebKitState } from '../../shared/webKit.ts';
import { request } from '../requests.ts';

export const fetchSettings = () => request<SettingsInfo>('/api/settings');

export const saveSettings = (settings: Settings) => request('/api/settings', settings);

export const saveLeadModel = (modelId: string) => request('/api/lead-model', { modelId });

export const fetchEngines = () => request<EngineInfo[]>('/api/engines');

export const requestEngineAction = (engineId: string, action: EngineAction) =>
  request('/api/engine-action', { engineId, action });

export const requestModelAction = (engineId: string, modelName: string, action: ModelAction) =>
  request('/api/model-action', { engineId, modelName, action });

export const fetchWebKit = () => request<WebKitState>('/api/web-kit');

export const installWebKit = () => request('/api/web-kit-install', {});

export const fetchSample = () => request<{ state: SampleState }>('/api/sample');

export const loadSample = () => request<{ goalId: string }>('/api/sample', { action: 'load' });

export const removeSample = () => request('/api/sample', { action: 'remove' });

export const requestConnectionCheck = (providerId: string) =>
  request<ConnectionCheck>('/api/connection-check', { providerId });
