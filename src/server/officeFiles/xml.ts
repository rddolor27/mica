import { failAsDamaged, UnreadableFile } from './unreadableFile.ts';

const MAX_DEPTH = 500;
const FORBIDDEN_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu;
const HIGHEST_CODE_POINT = 0x10ffff;

const NAMED_CHARACTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export type OpenTag = { kind: 'open'; name: string; attributes: string };

export type XmlPiece = OpenTag | { kind: 'close'; name: string } | { kind: 'text'; text: string };

export function* readXml(xml: string): Generator<XmlPiece> {
  const openNames: string[] = [];
  let at = 0;
  while (at < xml.length) {
    const tagStart = xml.indexOf('<', at);
    const textEnd = tagStart === -1 ? xml.length : tagStart;
    if (textEnd > at) yield { kind: 'text', text: decodeCharacters(xml.slice(at, textEnd)) };
    if (tagStart === -1) break;

    if (xml.startsWith('<!--', tagStart)) {
      at = findEndOf(xml, '-->', tagStart);
    } else if (xml.startsWith('<![CDATA[', tagStart)) {
      at = findEndOf(xml, ']]>', tagStart);
      yield { kind: 'text', text: xml.slice(tagStart + 9, at - 3) };
    } else if (xml.startsWith('<?', tagStart)) {
      at = findEndOf(xml, '?>', tagStart);
    } else if (xml.startsWith('<!', tagStart)) {
      throw new UnreadableFile('has its own definitions inside, and Mica does not open those.');
    } else {
      at = findTagEnd(xml, tagStart);
      const tag = xml.slice(tagStart + 1, at - 1);
      if (tag.startsWith('/')) {
        const name = readLocalName(tag.slice(1));
        if (openNames.pop() !== name) failAsDamaged();
        yield { kind: 'close', name };
        continue;
      }
      const isEmpty = tag.endsWith('/');
      const name = readLocalName(tag);
      yield { kind: 'open', name, attributes: isEmpty ? tag.slice(0, -1) : tag };
      if (isEmpty) yield { kind: 'close', name };
      else if (openNames.push(name) > MAX_DEPTH) failAsDamaged();
    }
  }
  if (openNames.length > 0) failAsDamaged();
}

export function readAttribute({ attributes }: OpenTag, name: string): string | null {
  const match = new RegExp(`\\s(?:[\\w.-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributes);
  return match ? decodeCharacters(match[1] ?? match[2] ?? '') : null;
}

export function writeXmlText(text: string): string {
  return text
    .replace(FORBIDDEN_CHARACTERS, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function findEndOf(xml: string, mark: string, from: number): number {
  const start = xml.indexOf(mark, from);
  return start === -1 ? failAsDamaged() : start + mark.length;
}

function findTagEnd(xml: string, tagStart: number): number {
  let at = tagStart + 1;
  while (at < xml.length) {
    const character = xml[at];
    at += 1;
    if (character === '>') return at;
    if (character === '"' || character === "'") at = findEndOf(xml, character, at);
  }
  return failAsDamaged();
}

function readLocalName(tag: string): string {
  const [fullName = ''] = /^[^\s/]*/.exec(tag) ?? [];
  return fullName.slice(fullName.indexOf(':') + 1);
}

function decodeCharacters(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(?:#x([\da-f]{1,8})|#(\d{1,8})|(\w{1,8}));/gi, (whole, hex, decimal, name) => {
    if (name) return NAMED_CHARACTERS[name] ?? whole;
    const codePoint = hex ? Number.parseInt(hex, 16) : Number(decimal);
    return codePoint <= HIGHEST_CODE_POINT ? String.fromCodePoint(codePoint) : whole;
  });
}
