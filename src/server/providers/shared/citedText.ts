import type { WebSource } from '../../../shared/events.ts';

export type CitedText = { text: string; sources: WebSource[] };

const TAG = /<\/?[a-z][\w-]*>/gi;
const DIRECTION_MARKS = /\p{Bidi_Control}/gu;

export function joinCitedText(parts: CitedText[]): CitedText {
  const sources: WebSource[] = [];
  const texts = parts.map((part) => {
    const text = cleanWebText(part.text);
    const numbers = part.sources.flatMap(({ title, url }) => {
      const address = readWebAddress(url);
      return address
        ? [findSourceNumber(sources, { title: cleanWebText(title), url: address })]
        : [];
    });
    if (numbers.length === 0) return text;
    return `${text.trimEnd()} ${[...new Set(numbers)].map((number) => `[${number}]`).join('')}`;
  });
  return { text: texts.join('').trim(), sources };
}

function findSourceNumber(sources: WebSource[], source: WebSource): number {
  const index = sources.findIndex(({ url }) => url === source.url);
  return index >= 0 ? index + 1 : sources.push(source);
}

function cleanWebText(text: string): string {
  return text.replace(DIRECTION_MARKS, '').replace(TAG, '');
}

function readWebAddress(text: string): string | null {
  const address = URL.parse(text);
  return address && ['https:', 'http:'].includes(address.protocol) ? address.href : null;
}
