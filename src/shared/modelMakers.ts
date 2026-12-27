export type ModelMaker = { name: string; words: string[]; families: string[] };

export function findWordStart(text: string, word: string): number {
  return text.toLowerCase().search(new RegExp(`(?<![a-z])${word.toLowerCase()}`));
}

export function findMaker(modelName: string, makers: ModelMaker[]): ModelMaker | null {
  const [first] = makers
    .flatMap((maker) =>
      maker.words.map((word) => ({ maker, position: findWordStart(modelName, word) })),
    )
    .filter(({ position }) => position >= 0)
    .toSorted((a, b) => a.position - b.position);
  return first?.maker ?? null;
}

export function findFamily(modelName: string, { families }: ModelMaker): string | null {
  return families.find((family) => findWordStart(modelName, family) >= 0) ?? null;
}
