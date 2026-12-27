import type { Engine, ServedModel } from '../engine.ts';
import { getLocally } from '../shared/localHttp.ts';

export const CHECK_TIME_LIMIT_MS = 1500;
export const REQUEST_TIME_LIMIT_MS = 30_000;

export type EngineAnswer =
  | { state: 'running'; address: string; models: ServedModel[] }
  | { state: 'starting' }
  | { state: 'asksForKey' }
  | { state: 'silent' };

export async function askForModels(
  engine: Engine,
  timeLimitMs: number,
  stopSignal?: AbortSignal,
): Promise<EngineAnswer> {
  const timeLimit = AbortSignal.timeout(timeLimitMs);
  const signal = stopSignal ? AbortSignal.any([stopSignal, timeLimit]) : timeLimit;
  const answers = await Promise.all(
    [engine.address, ...(engine.otherAddresses ?? [])].map((address) =>
      askAddress(engine, address, signal),
    ),
  );
  stopSignal?.throwIfAborted();
  return (
    answers.find(({ state }) => state === 'running') ??
    answers.find(({ state }) => state !== 'silent') ?? { state: 'silent' }
  );
}

async function askAddress(
  { modelListPath, readModelList }: Engine,
  address: string,
  signal: AbortSignal,
): Promise<EngineAnswer> {
  try {
    const response = await getLocally(address + modelListPath, signal);
    const reading = readModelList(response, address);
    if (reading === null) return { state: 'silent' };
    if (typeof reading === 'string') return { state: reading };
    return { state: 'running', address, models: reading };
  } catch {
    return { state: 'silent' };
  }
}
