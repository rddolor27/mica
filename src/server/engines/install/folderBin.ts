import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const MOVE_LIMIT_MS = 10_000;
const MOVE_RETRY_DELAY_MS = 200;

export class FolderBin {
  readonly #binFolder: string;

  constructor(binFolder: string) {
    this.#binFolder = binFolder;
  }

  async moveIn(folder: string): Promise<string | null> {
    await mkdir(this.#binFolder, { recursive: true });
    const target = join(this.#binFolder, randomUUID());
    const lastTryMs = Date.now() + MOVE_LIMIT_MS;
    while (true) {
      try {
        await rename(folder, target);
        return null;
      } catch (error) {
        if (Date.now() > lastTryMs) {
          console.error(error);
          return 'Nothing was deleted, because another program still uses its files. Close it, then try again.';
        }
        await wait(MOVE_RETRY_DELAY_MS);
      }
    }
  }

  async empty(): Promise<string | null> {
    try {
      await rm(this.#binFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      return null;
    } catch (error) {
      console.error(error);
      return 'Some of its files are not deleted yet. Mica tries again when you open it the next time.';
    }
  }
}
