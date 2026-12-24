import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import type { DiffLine, SavedFileChange } from '../../shared/events.ts';
import { rebuildLinesBefore } from './fileDiff.ts';
import { BYTE_ORDER_MARK, findFingerprint } from './textFile.ts';
import { describeFileProblem, findPlace, refuse, type Refusal } from './workFolder.ts';

const LINE_BREAKS = ['\n', '\r\n'];

export function undoChange(
  folder: string,
  { path, isNew, lines, fingerprints }: SavedFileChange,
): { ok: true } | Refusal {
  const place = findPlace(folder, path);
  if (!place.ok || !place.exists) {
    return refuse(`Nothing was taken back, because ${path} is not there anymore.`);
  }
  try {
    const content = readFileSync(place.fullPath);
    if (findFingerprint(content) !== fingerprints?.after) {
      return refuse(
        `Nothing was taken back, because ${path} changed after the agent wrote it. That newer text would be lost.`,
      );
    }
    if (isNew) {
      unlinkSync(place.fullPath);
      return { ok: true };
    }
    const contentBefore = rebuildContentsBefore(content.toString('utf8'), lines).find(
      (rebuilt) => findFingerprint(rebuilt) === fingerprints.before,
    );
    if (contentBefore === undefined) {
      return refuse(
        `Nothing was taken back, because Mica did not save the complete earlier text of ${path}. That happens when an API key was in it.`,
      );
    }
    writeFileSync(place.fullPath, contentBefore);
    return { ok: true };
  } catch (error) {
    return refuse(`Nothing was taken back. ${describeFileProblem(path, error)}`);
  }
}

export function describeUndo({ path, isNew }: { path: string; isNew: boolean }): string {
  return isNew
    ? `The owner took back your new file ${path}, so it is not there anymore.`
    : `The owner took back your change of ${path}, so the file is as it was before that change.`;
}

function rebuildContentsBefore(contentAfter: string, changedLines: DiffLine[]): string[] {
  const mark = contentAfter.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
  const textAfter = contentAfter.slice(mark.length);
  return LINE_BREAKS.map(
    (lineBreak) =>
      mark + rebuildLinesBefore(textAfter.split(lineBreak), changedLines).join(lineBreak),
  );
}
