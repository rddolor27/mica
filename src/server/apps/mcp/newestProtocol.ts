import { isRecord, type JsonRecord } from '../../providers/shared/answerParts.ts';

export const NEWEST_PROTOCOL = '2026-07-28';

const NAME_OF_MARK = 'x-mcp-header';
const USABLE_HEADER_NAME = /^[!#$%&'*+.^_`|~\w-]+$/;
const MARKED_TYPES = ['string', 'integer', 'boolean'];
const ENCODED_TEXT = /^=\?base64\?.*\?=$/;
const PLAIN_TEXT = /^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/;

type MarkedField = { headerName: string; path: string[] };

export function addNewestMeta(params: JsonRecord, clientInfo: JsonRecord): JsonRecord {
  return {
    ...params,
    _meta: {
      'io.modelcontextprotocol/protocolVersion': NEWEST_PROTOCOL,
      'io.modelcontextprotocol/clientInfo': clientInfo,
      'io.modelcontextprotocol/clientCapabilities': {},
    },
  };
}

export function writeNewestHeaders(
  method: string,
  params: JsonRecord,
  form: JsonRecord,
): Record<string, string> {
  const fields = findMarkedFields(form) ?? [];
  const values = fields.map(({ headerName, path }) => [
    `Mcp-Param-${headerName}`,
    readValueAt(params.arguments, path),
  ]);
  return {
    'MCP-Protocol-Version': NEWEST_PROTOCOL,
    'Mcp-Method': method,
    ...(typeof params.name === 'string' && { 'Mcp-Name': encodeHeader(params.name) }),
    ...Object.fromEntries(
      values.flatMap(([name, value]) =>
        value === undefined || value === null ? [] : [[name, encodeHeader(String(value))]],
      ),
    ),
  };
}

export function hasBrokenHeaderMark(form: JsonRecord): boolean {
  return findMarkedFields(form) === null;
}

function findMarkedFields(form: JsonRecord): MarkedField[] | null {
  const fields = listMarkedFields(form, []);
  const names = fields.map(({ headerName }) => headerName.toLowerCase());
  const areUsable =
    names.every((name) => USABLE_HEADER_NAME.test(name)) &&
    new Set(names).size === names.length &&
    fields.length === countMarks(form);
  return areUsable ? fields : null;
}

function listMarkedFields(form: JsonRecord, path: string[]): MarkedField[] {
  const properties = isRecord(form.properties) ? Object.entries(form.properties) : [];
  return properties.flatMap(([name, property]) => {
    if (!isRecord(property)) return [];
    const mark = property[NAME_OF_MARK];
    const isMarked = typeof mark === 'string' && MARKED_TYPES.includes(String(property.type));
    return [
      ...(isMarked ? [{ headerName: mark, path: [...path, name] }] : []),
      ...listMarkedFields(property, [...path, name]),
    ];
  });
}

function countMarks(part: unknown): number {
  if (typeof part !== 'object' || part === null) return 0;
  const inside = Object.values(part).reduce((count, value) => count + countMarks(value), 0);
  return inside + (Object.hasOwn(part, NAME_OF_MARK) ? 1 : 0);
}

function readValueAt(input: unknown, path: string[]): unknown {
  return path.reduce<unknown>((value, name) => (isRecord(value) ? value[name] : undefined), input);
}

function encodeHeader(value: string): string {
  const isPlain = value === '' || (PLAIN_TEXT.test(value) && !ENCODED_TEXT.test(value));
  return isPlain ? value : `=?base64?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}
