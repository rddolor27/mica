import { globSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  cleanErrorDetail,
  isRecord,
  isRecordList,
  isTokenCount,
} from '../../providers/shared/answerParts.ts';
import type { Engine, ModelOffer, ModelStore } from '../engine.ts';
import {
  deleteLocally,
  getLocally,
  postForLines,
  postLocally,
  readBody,
  wasNothingListening,
} from '../shared/localHttp.ts';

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

  async listLoaded({ address }, signal) {
    const models = readBody(await getLocally(`${address}/api/ps`, signal))?.models;
    return isRecordList(models) ? models.map(({ name }) => String(name)) : [];
  },

  load(engine, modelName, contextTokens, signal) {
    const options = { num_ctx: contextTokens };
    return sendWithoutMessages(engine, { model: modelName, options }, 'load', signal);
  },

  unload(engine, modelName, signal) {
    return sendWithoutMessages(engine, { model: modelName, keep_alive: 0 }, 'unload', signal);
  },
};

async function sendWithoutMessages(
  { address, label }: Engine,
  fields: { model: string; options?: { num_ctx: number }; keep_alive?: number },
  purpose: 'load' | 'unload',
  signal: AbortSignal,
): Promise<string | null> {
  try {
    const url = `${address}/api/chat`;
    const { status, value } = await postLocally(url, { ...fields, messages: [] }, signal);
    return status === 200
      ? null
      : `${label} could not ${purpose} it. ${readError(value)}`.trim();
  } catch (error) {
    signal.throwIfAborted();
    return wasNothingListening(error)
      ? `${label} is not running.`
      : `${label} closed before it could ${purpose} the model.`;
  }
}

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
