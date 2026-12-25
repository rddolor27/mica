import { readFile, stat } from 'node:fs/promises';
import { MAX_FILE_BYTES } from '../../shared/attachedFiles.ts';
import { findClosedKind, isDocument, readDocumentText } from '../documentText.ts';
import { readTextFile } from './textFile.ts';
import { describeFileProblem, type Place, refuse, type Refusal } from './workFolder.ts';

export function canHoldPlainText(path: string): boolean {
  return !isDocument(path) && findClosedKind(path) === null;
}

export async function readAsText(place: Place): Promise<{ ok: true; text: string } | Refusal> {
  const { fullPath, path } = place;
  const closedKind = findClosedKind(path);
  if (closedKind && place.exists) {
    return refuse(
      `${path} is ${closedKind}, and Mica cannot read those. Ask the owner to save it as .docx, .xlsx, .pdf or .txt.`,
    );
  }
  if (!isDocument(path)) return readTextFile(place);
  try {
    const { size } = await stat(fullPath);
    if (size > MAX_FILE_BYTES) {
      return refuse(
        `${path} is too big. Word, Excel and PDF files of up to ${MAX_FILE_BYTES / 1_000_000} MB can be opened.`,
      );
    }
    const read = await readDocumentText(path, await readFile(fullPath));
    return read.ok ? read : refuse(`${path} ${read.problem}`);
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}
