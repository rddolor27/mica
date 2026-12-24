import { posix } from 'node:path';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { failAsDamaged, failAsTooBig, readOrFail, UnreadableFile } from './unreadableFile.ts';
import { readAttribute, readXml, type XmlPiece } from './xml.ts';

const END_MARK = 0x06054b50;
const ENTRY_MARK = 0x02014b50;
const PART_MARK = 0x04034b50;
const END_BYTES = 22;
const ENTRY_BYTES = 46;
const PART_HEADER_BYTES = 30;
const LONGEST_COMMENT_BYTES = 0xffff;
const VERSION_NEEDED = 20;
const USES_UTF8_NAMES = 0x0800;
const IS_ENCRYPTED = 0x0001;
const FIRST_DAY_OF_1980 = 0x0021;
const STORED = 0;
const DEFLATED = 8;

const MAX_PARTS = 10_000;
const MAX_UNPACKED_BYTES = 40_000_000;

type Entry = {
  method: number;
  flags: number;
  checksum: number;
  packedBytes: number;
  start: number;
};

export type Relation = { type: string; target: string };

export type Archive = {
  readPart(name: string): Iterable<XmlPiece> | null;
  readRelations(partName: string): Map<string, Relation>;
};

export type Part = { name: string; text: string };

export function openArchive(bytes: Buffer): Archive {
  const entries = readOrFail(() => listEntries(bytes));
  let unpackedBytes = 0;

  return { readPart, readRelations };

  function readPart(name: string): Iterable<XmlPiece> | null {
    const entry = entries.get(name);
    if (!entry) return null;
    const content = readOrFail(() => unpack(bytes, entry, MAX_UNPACKED_BYTES - unpackedBytes));
    unpackedBytes += content.length;
    return readXml(
      readOrFail(() => new TextDecoder('utf-8', { fatal: true }).decode(content)),
    );
  }

  function readRelations(partName: string): Map<string, Relation> {
    const folder = posix.dirname(partName);
    const fileName = posix.join(folder, '_rels', `${posix.basename(partName)}.rels`);
    const relations = new Map<string, Relation>();
    for (const piece of readPart(fileName) ?? []) {
      if (piece.kind !== 'open' || piece.name !== 'Relationship') continue;
      if (readAttribute(piece, 'TargetMode') === 'External') continue;
      relations.set(readAttribute(piece, 'Id') ?? '', {
        type: (readAttribute(piece, 'Type') ?? '').split('/').at(-1) ?? '',
        target: findPartName(folder, readAttribute(piece, 'Target') ?? ''),
      });
    }
    return relations;
  }
}

export function findPartOfType(relations: Map<string, Relation>, type: string): string | null {
  return [...relations.values()].find((relation) => relation.type === type)?.target ?? null;
}

export function findMainPart(archive: Archive): string {
  return findPartOfType(archive.readRelations(''), 'officeDocument') ?? failAsDamaged();
}

export function packArchive(parts: Part[]): Buffer {
  const packedParts: Buffer[] = [];
  const entries: Buffer[] = [];
  let start = 0;
  for (const { name, text } of parts) {
    const nameBytes = Buffer.from(name);
    const content = Buffer.from(text);
    const packed = deflateRawSync(content);
    const facts = describePart(nameBytes, content, packed);
    packedParts.push(Buffer.concat([writeNumber(PART_MARK, 4), facts, nameBytes, packed]));
    entries.push(
      Buffer.concat([
        writeNumber(ENTRY_MARK, 4),
        writeNumber(VERSION_NEEDED, 2),
        facts,
        Buffer.alloc(10),
        writeNumber(start, 4),
        nameBytes,
      ]),
    );
    start += PART_HEADER_BYTES + nameBytes.length + packed.length;
  }
  const directory = Buffer.concat(entries);
  const end = Buffer.concat([
    writeNumber(END_MARK, 4),
    Buffer.alloc(4),
    writeNumber(parts.length, 2),
    writeNumber(parts.length, 2),
    writeNumber(directory.length, 4),
    writeNumber(start, 4),
    Buffer.alloc(2),
  ]);
  return Buffer.concat([...packedParts, directory, end]);
}

function describePart(nameBytes: Buffer, content: Buffer, packed: Buffer): Buffer {
  return Buffer.concat([
    writeNumber(VERSION_NEEDED, 2),
    writeNumber(USES_UTF8_NAMES, 2),
    writeNumber(DEFLATED, 2),
    Buffer.alloc(2),
    writeNumber(FIRST_DAY_OF_1980, 2),
    writeNumber(crc32(content), 4),
    writeNumber(packed.length, 4),
    writeNumber(content.length, 4),
    writeNumber(nameBytes.length, 2),
    Buffer.alloc(2),
  ]);
}

function writeNumber(value: number, byteCount: number): Buffer {
  const bytes = Buffer.alloc(byteCount);
  bytes.writeUIntLE(value, 0, byteCount);
  return bytes;
}

function listEntries(bytes: Buffer): Map<string, Entry> {
  const end = findEnd(bytes);
  const entryCount = bytes.readUInt16LE(end + 10);
  if (entryCount > MAX_PARTS) return failAsTooBig();
  const entries = new Map<string, Entry>();
  let at = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < entryCount; index++) {
    if (bytes.readUInt32LE(at) !== ENTRY_MARK) return failAsDamaged();
    const nameLength = bytes.readUInt16LE(at + 28);
    const nameStart = at + ENTRY_BYTES;
    entries.set(bytes.toString('utf8', nameStart, nameStart + nameLength), {
      flags: bytes.readUInt16LE(at + 8),
      method: bytes.readUInt16LE(at + 10),
      checksum: bytes.readUInt32LE(at + 16),
      packedBytes: bytes.readUInt32LE(at + 20),
      start: bytes.readUInt32LE(at + 42),
    });
    at = nameStart + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return entries;
}

function findEnd(bytes: Buffer): number {
  const lastStart = bytes.length - END_BYTES;
  const firstStart = Math.max(0, lastStart - LONGEST_COMMENT_BYTES);
  for (let at = lastStart; at >= firstStart; at--) {
    if (bytes.readUInt32LE(at) === END_MARK) return at;
  }
  return failAsDamaged();
}

function unpack(bytes: Buffer, entry: Entry, mostBytes: number): Buffer {
  const { flags, method, start, packedBytes, checksum } = entry;
  if (flags & IS_ENCRYPTED) throw new UnreadableFile('is locked with a password.');
  if (bytes.readUInt32LE(start) !== PART_MARK) return failAsDamaged();
  const contentStart =
    start + PART_HEADER_BYTES + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
  const packed = bytes.subarray(contentStart, contentStart + packedBytes);
  if (method !== STORED && method !== DEFLATED) return failAsDamaged();
  if (method === STORED && packed.length > mostBytes) return failAsTooBig();
  const content =
    method === STORED
      ? packed
      : inflateRawSync(packed, { maxOutputLength: Math.max(1, mostBytes) });
  return crc32(content) === checksum ? content : failAsDamaged();
}

function findPartName(folder: string, target: string): string {
  const name = target.startsWith('/') ? posix.normalize(target).slice(1) : posix.join(folder, target);
  return name.startsWith('..') ? failAsDamaged() : name;
}
