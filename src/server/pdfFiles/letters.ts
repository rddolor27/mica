import { readFileSync } from 'node:fs';

type LetterTables = {
  glyphNames: Record<string, string>;
  standardEncoding: (string | null)[];
  symbolEncoding: (string | null)[];
  signs: Record<string, Record<string, string>>;
  widthsFromSpace: Record<string, number[]>;
};

const FIRST_PRINTED_CODE = 32;
const FIRST_PRIVATE_CODE = 0xf000;
const LAST_PRIVATE_CODE = 0xf0ff;
const ACCENTS: Record<string, string> = {
  acute: '\u0301',
  breve: '\u0306',
  caron: '\u030c',
  cedilla: '\u0327',
  circumflex: '\u0302',
  commaaccent: '\u0326',
  dieresis: '\u0308',
  dotaccent: '\u0307',
  grave: '\u0300',
  hungarumlaut: '\u030b',
  macron: '\u0304',
  ogonek: '\u0328',
  ring: '\u030a',
  tilde: '\u0303',
};
const LETTER_WITH_ACCENT = new RegExp(`^([A-Za-z])(${Object.keys(ACCENTS).join('|')})$`);

const { glyphNames, standardEncoding, symbolEncoding, signs, widthsFromSpace }: LetterTables =
  JSON.parse(readFileSync(new URL('letters.json', import.meta.url), 'utf8'));

export type Encoding = (string | null)[];

export function findEncoding(name: string | null, fontName: string): Encoding | null {
  switch (name) {
    case 'WinAnsiEncoding':
      return decodeAllCodes('windows-1252');
    case 'MacRomanEncoding':
      return decodeAllCodes('macintosh');
    case 'StandardEncoding':
      return standardEncoding;
  }
  return fontName === 'Symbol' ? symbolEncoding : null;
}

export function getStandardEncoding(): Encoding {
  return standardEncoding;
}

export function readGlyphName(name: string): string | null {
  const [base = ''] = name.split('.');
  if (/^[A-Za-z]$/.test(base)) return base;
  const known = glyphNames[base];
  if (known !== undefined) return known;
  const [, letter = '', accent = ''] = LETTER_WITH_ACCENT.exec(base) ?? [];
  if (letter !== '') return (letter + ACCENTS[accent]).normalize('NFC');
  const [, codes = ''] = /^(?:uni((?:[\dA-F]{4})+)|u([\dA-F]{4,6}))$/.exec(base) ?? [];
  if (codes !== '') {
    return codes.replace(/.{4}/g, (code) => String.fromCharCode(Number.parseInt(code, 16)));
  }
  const parts = base.split('_').map((part) => glyphNames[part] ?? (part.length === 1 ? part : null));
  return parts.length > 1 && parts.every((part) => part !== null) ? parts.join('') : null;
}

export function readSign(fontName: string, code: number): string | null {
  const table = Object.entries(signs).find(([name]) => fontName.startsWith(name))?.[1];
  return table ? (table[String.fromCharCode(code)] ?? '\u2022') : null;
}

export function replacePrivateLetters(text: string, fontName: string): string {
  return text.replace(/[\ue000-\uf8ff]/g, (letter) => {
    const code = letter.charCodeAt(0);
    if (code < FIRST_PRIVATE_CODE || code > LAST_PRIVATE_CODE) return '\ufffd';
    const plainCode = code - FIRST_PRIVATE_CODE;
    return readSign(fontName, plainCode) ?? symbolEncoding[plainCode] ?? '\ufffd';
  });
}

export function findUsualWidth(fontName: string, code: number): number {
  if (/courier|mono/i.test(fontName)) return 600;
  const widths = widthsFromSpace[/times|serif|roman/i.test(fontName) ? 'Times' : 'Helvetica'];
  return widths?.[code - FIRST_PRINTED_CODE] ?? 500;
}

function decodeAllCodes(label: string): Encoding {
  const decoder = new TextDecoder(label);
  return Array.from({ length: 256 }, (_, code) =>
    code < FIRST_PRINTED_CODE ? null : decoder.decode(Uint8Array.of(code)).replace('\u00ad', '-'),
  );
}
