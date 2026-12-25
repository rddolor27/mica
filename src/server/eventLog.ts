import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { HarnessEvent, NewEvent } from '../shared/events.ts';
import { redactSecrets } from './secrets.ts';

const LOCK_WAIT_MS = 1000;
const SQLITE_BUSY = 5;

export type FileText = { id: string; name: string; text: string };

type EventRow = {
  seq: number;
  id: string;
  time: string;
  form_version: number;
  goal_id: string;
  run_id: string | null;
  role_id: string | null;
  type: string;
  data: string;
};

type EventListener = (event: HarnessEvent) => void;

export class EventLog {
  readonly #database: DatabaseSync;
  readonly #listeners = new Set<EventListener>();

  constructor(filePath: string) {
    this.#database = new DatabaseSync(filePath, { timeout: LOCK_WAIT_MS });
    this.#database.exec(`
      PRAGMA locking_mode = EXCLUSIVE;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        time TEXT NOT NULL,
        form_version INTEGER NOT NULL,
        goal_id TEXT NOT NULL,
        run_id TEXT,
        role_id TEXT,
        type TEXT NOT NULL,
        data TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS events_by_run ON events (run_id, seq);
      CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL,
        name TEXT NOT NULL,
        text TEXT NOT NULL
      ) STRICT;
    `);
  }

  append(event: NewEvent, files: FileText[] = []): HarnessEvent {
    const saved = this.#changeTogether(() => {
      const addFile = this.#database.prepare(
        'INSERT INTO files (id, goal_id, name, text) VALUES (?, ?, ?, ?)',
      );
      for (const { id, name, text } of files) addFile.run(id, event.goalId, name, text);
      return this.#save(event);
    });
    this.#tellListeners(saved);
    return saved;
  }

  deleteGoal(lastEvent: NewEvent): void {
    const saved = this.#changeTogether(() => {
      this.#database.prepare('DELETE FROM events WHERE goal_id = ?').run(lastEvent.goalId);
      this.#database.prepare('DELETE FROM files WHERE goal_id = ?').run(lastEvent.goalId);
      return this.#save(lastEvent);
    });
    this.#database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    this.#tellListeners(saved);
  }

  readFiles(fileIds: string[]): FileText[] {
    const findFile = this.#database.prepare('SELECT id, name, text FROM files WHERE id = ?');
    return fileIds.flatMap((id) => (findFile.get(id) as FileText | undefined) ?? []);
  }

  #changeTogether(change: () => HarnessEvent): HarnessEvent {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const saved = change();
      this.#database.exec('COMMIT');
      return saved;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  #tellListeners(event: HarnessEvent): void {
    for (const listener of this.#listeners) listener(event);
  }

  #save(event: NewEvent): HarnessEvent {
    const data = redactSecrets(JSON.stringify(event.data));
    const stamp = { id: randomUUID(), time: new Date().toISOString(), formVersion: 1 as const };
    const { lastInsertRowid } = this.#database
      .prepare(
        `INSERT INTO events (id, time, form_version, goal_id, run_id, role_id, type, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        stamp.id,
        stamp.time,
        stamp.formVersion,
        event.goalId,
        event.runId,
        event.roleId,
        event.type,
        data,
      );
    return {
      ...event,
      ...stamp,
      data: JSON.parse(data),
      seq: Number(lastInsertRowid),
    } as HarnessEvent;
  }

  readAfter(seq: number): HarnessEvent[] {
    return this.#database
      .prepare('SELECT * FROM events WHERE seq > ? ORDER BY seq')
      .all(seq)
      .map((row) => parseEventRow(row as EventRow));
  }

  readRun(runId: string): HarnessEvent[] {
    return this.#database
      .prepare('SELECT * FROM events WHERE run_id = ? ORDER BY seq')
      .all(runId)
      .map((row) => parseEventRow(row as EventRow));
  }

  subscribe(listener: EventListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

export function describeSaveProblem(error: unknown): string | null {
  const { code, errstr } = error as { code?: string; errstr?: string };
  return code === 'ERR_SQLITE_ERROR'
    ? `The app could not save this (${errstr}). Check the free space on the disk, then try again.`
    : null;
}

export function describeLogProblem(filePath: string, error: unknown): string {
  if ((error as { errcode?: number }).errcode === SQLITE_BUSY) {
    return `The app is already open, or another program is using ${filePath}. Close that one first.`;
  }
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot use your saved work in ${filePath}: ${reason}. Put back a copy of that file, or move it to another folder to start without it.`;
}

function parseEventRow(row: EventRow): HarnessEvent {
  return {
    seq: row.seq,
    id: row.id,
    time: row.time,
    formVersion: row.form_version,
    goalId: row.goal_id,
    runId: row.run_id,
    roleId: row.role_id,
    type: row.type,
    data: JSON.parse(row.data),
  } as HarnessEvent;
}
