import { isTokenCount } from '../../providers/answerParts.ts';
import type { ServedModel } from '../engine.ts';

export function readTokenLimit(value: unknown): number | null {
  return isTokenCount(value) && value > 0 ? value : null;
}

export function isContextTooSmall(model: ServedModel, minContextTokens: number): boolean {
  return model.contextTokens !== null && model.contextTokens < minContextTokens;
}

export function describeSmallContext(model: ServedModel, minContextTokens: number): string {
  const limit = (model.contextTokens ?? 0).toLocaleString('en-US');
  const minimum = minContextTokens.toLocaleString('en-US');
  return `${shortenModelName(model.name)} can read only ${limit} tokens, which is too little for the team. Start it with a context of at least ${minimum}.`;
}

export function shortenModelName(modelName: string): string {
  const fileName = modelName.split(/[\\/]/).at(-1) ?? modelName;
  return fileName.replace(/\.(gguf|basalt)$/i, '');
}
