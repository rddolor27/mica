import type { WebSource } from '../../shared/events.ts';

export type CitedText = { text: string; sources: WebSource[] };

const TAG = /<\/?[a-z][\w-]*>/gi;

export function joinCitedText(parts: CitedText[]): CitedText {
  const sources: WebSource[] = [];
  const texts = parts.map((part) => {
    const text = removeTags(part.text);
    const numbers = part.sources
      .filter(({ url }) => isWebAddress(url))
      .map(({ title, url }) => findSourceNumber(sources, { title: removeTags(title), url }));
    if (numbers.length === 0) return text;
    return `${text.trimEnd()} ${[...new Set(numbers)].map((number) => `[${number}]`).join('')}`;
  });
  return { text: texts.join('').trim(), sources };
}

function findSourceNumber(sources: WebSource[], source: WebSource): number {
  const index = sources.findIndex(({ url }) => url === source.url);
  return index >= 0 ? index + 1 : sources.push(source);
}

function removeTags(text: string): string {
  return text.replace(TAG, '');
}

function isWebAddress(address: string): boolean {
  const protocol = URL.parse(address)?.protocol;
  return protocol === 'https:' || protocol === 'http:';
}
