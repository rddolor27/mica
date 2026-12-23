import type { WebFinding } from './events.ts';

const WEB_ADDRESS = /(https?:\/\/\S+)/;
const CLOSING_MARKS = /[.,;:!?)\]"'\u201d]+$/;

export type SupportPart = { kind: 'text' | 'knownSource' | 'unknownSource'; text: string };

export function splitAtSources(support: string, findings: WebFinding[]): SupportPart[] {
  const knownAddresses = new Set(
    findings.flatMap(({ sources }) => sources.map(({ url }) => url)),
  );
  return support.split(WEB_ADDRESS).flatMap((text, index): SupportPart[] => {
    if (index % 2 === 0) return [{ kind: 'text', text }];
    const address = [text, text.replace(CLOSING_MARKS, '')].find((candidate) =>
      knownAddresses.has(candidate),
    );
    if (!address) return [{ kind: 'unknownSource', text }];
    return [
      { kind: 'knownSource', text: address },
      { kind: 'text', text: text.slice(address.length) },
    ];
  });
}
