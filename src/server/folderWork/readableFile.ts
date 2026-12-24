import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { readOfficeText } from '../officeFiles/officeText.ts';
import { readTextFile } from './textFile.ts';
import { describeFileProblem, type Place, refuse, type Refusal } from './workFolder.ts';

const MAX_OFFICE_FILE_BYTES = 20_000_000;
const OFFICE_FILE = /\.(doc|xls)[xm]$/i;

const WHAT_IS_CLOSED: Record<string, string> = {
  '.pdf': 'a PDF file',
  '.doc': 'an old Word file',
  '.xls': 'an old Excel file',
  '.xlsb': 'an Excel file in a special form',
  '.ppt': 'a PowerPoint file',
  '.pptx': 'a PowerPoint file',
  '.odt': 'an OpenDocument file',
  '.ods': 'an OpenDocument file',
};

export function canHoldPlainText(path: string): boolean {
  return !OFFICE_FILE.test(path) && !(extname(path).toLowerCase() in WHAT_IS_CLOSED);
}

export async function readAsText(place: Place): Promise<{ ok: true; text: string } | Refusal> {
  const { fullPath, path } = place;
  const closedKind = WHAT_IS_CLOSED[extname(path).toLowerCase()];
  if (closedKind && place.exists) {
    return refuse(
      `${path} is ${closedKind}, and Mica cannot read those. Ask the owner to save it as .docx, .xlsx or .txt.`,
    );
  }
  if (!OFFICE_FILE.test(path)) return readTextFile(place);
  try {
    const { size } = await stat(fullPath);
    if (size > MAX_OFFICE_FILE_BYTES) {
      return refuse(
        `${path} is too big. Word and Excel files of up to ${MAX_OFFICE_FILE_BYTES / 1_000_000} MB can be opened.`,
      );
    }
    const read = readOfficeText(await readFile(fullPath));
    return read.ok ? read : refuse(`${path} ${read.problem}`);
  } catch (error) {
    return refuse(describeFileProblem(path, error));
  }
}
