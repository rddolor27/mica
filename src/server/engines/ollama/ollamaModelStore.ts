import { globSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { cleanErrorDetail, isRecord, isTokenCount } from '../../providers/shared/answerParts.ts';
import type { Engine, ModelOffer, ModelStore } from '../engine.ts';
import { deleteLocally, postForLines, wasNothingListening } from '../shared/localHttp.ts';

const MANIFESTS = '{manifests/registry.ollama.ai,manifests-v2/ollama.com}/library/*/*';

export const ollamaModelStore: ModelStore = {
  listModels(engineFolder) {
    const paths = globSync(MANIFESTS, { cwd: join(engineFolder, 'models') });
    const names = paths.map((path) => `${basename(dirname(path))}:${basename(path)}`);
    return [...new Set(names)].sort();
  },

  async download(engine, offer, showDoneBytes, signal) {
    try {
      return await pullModel(engine, offer, showDoneBytes, signal);
    } catch (error) {
      signal.throwIfAborted();
      return wasNothingListening(error)
        ? `${engine.label} is not running.`
        : `${engine.label} closed before the download was finished.`;
    }
  },

  async remove({ address, label }, modelName, signal) {
    const { status, value } = await deleteLocally(
      `${address}/api/delete`,
      { model: modelName },
      signal,
    );
    return status === 200 ? null : `${label} did not delete it. ${readError(value)}`.trim();
  },
};

async function pullModel(
  { address, label }: Engine,
  { name, files, pageUrl }: ModelOffer,
  showDoneBytes: (doneBytes: number) => void,
  signal: AbortSignal,
): Promise<string | null> {
  const knownDigests = files.map(({ sha256 }) => `sha256:${sha256}`);
  const bytesByDigest = new Map<string, number>();
  for await (const line of postForLines(`${address}/api/pull`, { model: name }, signal)) {
    const problem = readError(line);
    if (problem) return `${label} could not download it. ${problem}`;
    if (!isRecord(line)) return `${label} sent an answer that this app cannot read.`;
    const { status, digest, completed = 0 } = line;
    if (status === 'success') return null;
    if (typeof digest !== 'string') continue;
    if (!knownDigests.includes(digest)) {
      return `${new URL(pageUrl).hostname} has another ${name} now than the one that Mica knows, so Mica stopped the download.`;
    }
    bytesByDigest.set(digest, isTokenCount(completed) ? completed : 0);
    showDoneBytes([...bytesByDigest.values()].reduce((sum, bytes) => sum + bytes, 0));
  }
  return `${label} stopped before the download was finished.`;
}

function readError(value: unknown): string {
  return isRecord(value) && typeof value.error === 'string' ? cleanErrorDetail(value.error) : '';
}
