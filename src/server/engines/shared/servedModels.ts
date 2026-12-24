import { isTokenCount } from '../../providers/shared/answerParts.ts';
import type { Engine, ServedModel } from '../engine.ts';

export function readTokenLimit(value: unknown): number | null {
  return isTokenCount(value) && value > 0 ? value : null;
}

export function findUnusableReason(
  { name, contextTokens, unusableReason }: ServedModel,
  minContextTokens: number,
): string | null {
  if (unusableReason) return unusableReason;
  if (contextTokens === null || contextTokens >= minContextTokens) return null;
  const limit = contextTokens.toLocaleString('en-US');
  const minimum = minContextTokens.toLocaleString('en-US');
  return `${shortenModelName(name)} can read only ${limit} tokens, and the team needs at least ${minimum}. Start it with a bigger context, or choose another model.`;
}

export function labelModel({ moreModels }: Engine, modelName: string): string {
  const offer = moreModels.find(({ name }) => name === modelName);
  return offer?.label ?? shortenModelName(modelName);
}

export function shortenModelName(modelName: string): string {
  const fileName = modelName.split(/[\\/]/).at(-1) ?? modelName;
  return fileName.replace(/\.(gguf|basalt)$/i, '');
}
