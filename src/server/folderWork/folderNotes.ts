import { existsSync } from 'node:fs';
import type { NotesReading } from '../../shared/events.ts';
import { readTextFileAtOnce } from './textFile.ts';
import { findPlace } from './workFolder.ts';

const NOTES_FILE_NAMES = ['AGENTS.md', 'CLAUDE.md'];
const MAX_NOTES_CHARACTERS = 16_000;

export type FolderNotes = NotesReading & { text: string };

export function readFolderNotes(folder: string): FolderNotes | null {
  if (!existsSync(folder)) return null;
  for (const fileName of NOTES_FILE_NAMES) {
    const place = findPlace(folder, fileName);
    if (place.ok && !place.exists) continue;
    const path = place.ok ? place.path : fileName;
    const file = place.ok ? readTextFileAtOnce(place) : place;
    if (!file.ok) return { path, text: '', isCut: false, problem: file.message };
    const isCut = file.text.length > MAX_NOTES_CHARACTERS;
    const text = file.text.slice(0, MAX_NOTES_CHARACTERS).toWellFormed();
    return { path, text, isCut, problem: null };
  }
  return null;
}
