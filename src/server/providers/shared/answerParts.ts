import { redactSecrets } from '../../secrets.ts';

const MAX_DETAIL_LENGTH = 400;

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRecordList(value: unknown): value is JsonRecord[] {
  return Array.isArray(value) && value.every(isRecord);
}

export function isTokenCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function parseToolArguments(argumentsText: string): unknown {
  return parseJson(argumentsText) ?? argumentsText;
}

export function cleanErrorDetail(detail: string): string {
  return redactSecrets(detail).slice(0, MAX_DETAIL_LENGTH);
}
