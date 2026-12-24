import { existsSync, readdirSync } from 'node:fs';
import { join, parse } from 'node:path';

const LOGO_FILE = /^[a-z0-9-]+\.(svg|png)$/;

type Logo = { name: string; address: string; filePath: string };

export class LogoShelf {
  readonly #logos: Map<string, Logo>;

  constructor(folders: string[]) {
    this.#logos = new Map(folders.flatMap(readLogos).map((logo) => [logo.name, logo]));
  }

  findAddress(name: string): string | null {
    return this.#logos.get(name)?.address ?? null;
  }

  findModelAddress(modelName: string): string | null {
    const [first] = [...this.#logos.values()]
      .map(({ name, address }) => ({ address, position: findWordStart(modelName, name) }))
      .filter(({ position }) => position >= 0)
      .toSorted((a, b) => a.position - b.position);
    return first?.address ?? null;
  }

  findFile(address: string): string | undefined {
    return [...this.#logos.values()].find((logo) => logo.address === address)?.filePath;
  }
}

function readLogos(folder: string): Logo[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((fileName) => LOGO_FILE.test(fileName))
    .map((fileName) => ({
      name: parse(fileName).name,
      address: `/logos/${fileName}`,
      filePath: join(folder, fileName),
    }));
}

function findWordStart(text: string, word: string): number {
  return text.toLowerCase().search(new RegExp(`(?<![a-z])${word}`));
}
