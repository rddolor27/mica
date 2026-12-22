import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { HarnessEvent, NewEvent } from '../shared/events.ts';
import { redactSecrets } from './secrets.ts';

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
    this.#database = new DatabaseSync(filePath);
    this.#database.exec(`
      PRAGMA journal_mode = WAL;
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
    `);
  }

  append(event: NewEvent): HarnessEvent {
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
    const saved = {
      ...event,
      ...stamp,
      data: JSON.parse(data),
      seq: Number(lastInsertRowid),
    } as HarnessEvent;
    for (const listener of this.#listeners) listener(saved);
    return saved;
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
