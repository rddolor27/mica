import type { WebSource } from '../../../shared/events.ts';
import type { JsonRecord } from '../../providers/shared/answerParts.ts';
import { type CitedText, joinCitedText } from '../../providers/shared/citedText.ts';

export function writeSearchInstructions(instructions: string, maxSearches: number): string {
  return `${instructions.trimEnd()}\n\nSearch at most ${maxSearches} times. Write the full address of the source after each fact.\n`;
}

export function citeFoundPages(answer: string, foundPages: JsonRecord[]): CitedText {
  const pages = foundPages.flatMap(({ title, url }): WebSource[] =>
    typeof title === 'string' && typeof url === 'string' ? [{ title, url }] : [],
  );
  if (pages.length === 0) return { text: answer.trim(), sources: [] };
  const address = createAddressPattern(pages);
  const link = `(?:\\[[^\\]]*\\]\\(${address}\\)|<?${address}>?)`;
  const citation = new RegExp(`\\(?${link}(?:(?:[\\s,;]|and)*${link})*\\)?`, 'g');
  const parts: CitedText[] = [];
  let readLength = 0;
  for (const { 0: mention, index } of answer.matchAll(citation)) {
    const addresses = [...mention.matchAll(new RegExp(address, 'g'))].map(([url]) => url);
    const sources = pages.filter(({ url }) => addresses.includes(url));
    parts.push({ text: answer.slice(readLength, index), sources });
    readLength = index + mention.length;
  }
  return joinCitedText([...parts, { text: answer.slice(readLength), sources: [] }]);
}

function createAddressPattern(pages: WebSource[]): string {
  const longestFirst = pages.map(({ url }) => url).sort((a, b) => b.length - a.length);
  const escaped = longestFirst.map((url) => url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return `(?:${escaped.join('|')})(?![\\w/-]|\\.\\w)`;
}
