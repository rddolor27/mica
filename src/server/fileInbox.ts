import { randomUUID } from 'node:crypto';
import {
  type AttachedFile,
  describeTooMuchText,
  findAttachProblem,
  MAX_ATTACHED_CHARACTERS,
} from '../shared/attachedFiles.ts';
import { findClosedKind, isDocument, readDocumentText } from './documentText.ts';
import type { FileText } from './eventLog.ts';
import { isClosed } from './folderWork/closedFiles.ts';
import { refuse, type Refusal } from './folderWork/workFolder.ts';
import { redactSecrets } from './secrets.ts';

const MOST_WAITING_FILES = 60;
const READABLE_KINDS = 'Word, Excel, PDF and text files';

const UTF16_MARKS = [
  { mark: Buffer.from([0xff, 0xfe]), encoding: 'utf-16le' },
  { mark: Buffer.from([0xfe, 0xff]), encoding: 'utf-16be' },
];

export type WaitingFile = AttachedFile & FileText;

export class FileInbox {
  readonly #waitingFiles = new Map<string, WaitingFile>();

  async addFile(
    name: string,
    bytes: Buffer,
  ): Promise<{ ok: true; file: AttachedFile } | Refusal> {
    const read = await readFileText(name, bytes);
    if (!read.ok) return refuse(`${name} ${read.problem}`);
    const text = redactSecrets(read.text.replaceAll('\r\n', '\n').trim());
    if (text === '') return refuse(`${name} has no text in it.`);
    if (text.length > MAX_ATTACHED_CHARACTERS) {
      return refuse(`${name} is too long. ${describeTooMuchText(text.length)}`);
    }
    const file = { id: randomUUID(), name, characterCount: text.length };
    this.#waitingFiles.set(file.id, { ...file, text });
    const [oldestId = ''] = this.#waitingFiles.keys();
    if (this.#waitingFiles.size > MOST_WAITING_FILES) this.#waitingFiles.delete(oldestId);
    return { ok: true, file };
  }

  findFiles(
    fileIds: string[],
    attachedFiles: AttachedFile[],
  ): { ok: true; files: WaitingFile[] } | Refusal {
    const files = [...new Set(fileIds)].map((id) => this.#waitingFiles.get(id));
    const foundFiles = files.filter((file) => file !== undefined);
    if (foundFiles.length < files.length) {
      return refuse('Mica does not have a file anymore. Remove the files, and attach them again.');
    }
    const problem = findAttachProblem(attachedFiles, foundFiles);
    return problem === null ? { ok: true, files: foundFiles } : refuse(problem);
  }

  forgetFiles(files: FileText[]): void {
    for (const { id } of files) this.#waitingFiles.delete(id);
  }
}

async function readFileText(
  name: string,
  bytes: Buffer,
): Promise<{ ok: true; text: string } | { ok: false; problem: string }> {
  if (isClosed(name)) {
    return { ok: false, problem: 'can hold keys or passwords, so Mica does not read it.' };
  }
  const closedKind = findClosedKind(name);
  if (closedKind) {
    return {
      ok: false,
      problem: `is ${closedKind}, and Mica cannot read those. Save it as .docx, .xlsx, .pdf or .txt first.`,
    };
  }
  return isDocument(name) ? readDocumentText(name, bytes) : decodePlainText(bytes);
}

function decodePlainText(bytes: Buffer): { ok: true; text: string } | { ok: false; problem: string } {
  const encoding = UTF16_MARKS.find(({ mark }) => bytes.subarray(0, 2).equals(mark))?.encoding;
  if (encoding) return { ok: true, text: new TextDecoder(encoding).decode(bytes) };
  if (bytes.includes(0)) {
    return { ok: false, problem: `is not a file that Mica can read. It reads ${READABLE_KINDS}.` };
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: true, text: new TextDecoder('windows-1252').decode(bytes) };
  }
}
