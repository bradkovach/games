import type {
  AcquireSettings,
  Events,
} from '@bradkovach/engines/acquire';
import type Database from 'better-sqlite3';

/** Acquire's extension of the shared `tables` table, plus its log. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS acquire_tables (
    table_id TEXT PRIMARY KEY REFERENCES tables(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('classic', 'tycoon')),
    secret_holdings INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS acquire_events (
    table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    event_json TEXT NOT NULL,
    PRIMARY KEY (table_id, seq)
  );
`;

interface SettingsRow {
  mode: AcquireSettings['mode'];
  secret_holdings: number;
}

export function appendEvents(
  db: Database.Database,
  tableId: string,
  fromSeq: number,
  events: readonly Events.Any[],
): void {
  const insert = db.prepare(
    `INSERT INTO acquire_events (table_id, seq, event_json)
      VALUES (?, ?, ?)`,
  );
  db.transaction(() => {
    events.forEach((event, i) =>
      insert.run(tableId, fromSeq + i, JSON.stringify(event)),
    );
  })();
}

export function getEventsByTableId(
  db: Database.Database,
  tableId: string,
): Events.Any[] {
  const rows = db
    .prepare(
      `SELECT event_json FROM acquire_events
        WHERE table_id = ? ORDER BY seq`,
    )
    .all(tableId) as { event_json: string }[];
  return rows.map(
    (row) => JSON.parse(row.event_json) as Events.Any,
  );
}

export function insertSettings(
  db: Database.Database,
  tableId: string,
  settings: AcquireSettings,
): void {
  db.prepare(
    `INSERT INTO acquire_tables (table_id, mode, secret_holdings)
      VALUES (?, ?, ?)`,
  ).run(tableId, settings.mode, settings.secretHoldings ? 1 : 0);
}

export function migrate(db: Database.Database): void {
  db.exec(SCHEMA);
}

/**
 * A table's settings, read as `SELECT t.*, a.* FROM tables t JOIN
 * acquire_tables a ON t.id = a.table_id`; only `a`'s columns matter.
 */
export function readSettings(
  db: Database.Database,
  tableId: string,
): AcquireSettings {
  const row = db
    .prepare(
      `SELECT a.mode, a.secret_holdings FROM tables t
        JOIN acquire_tables a ON t.id = a.table_id
        WHERE t.id = ?`,
    )
    .get(tableId) as SettingsRow | undefined;
  if (!row) {
    throw new Error('Table not found');
  }
  return {
    mode: row.mode,
    secretHoldings: row.secret_holdings === 1,
  };
}

export function updateSettings(
  db: Database.Database,
  tableId: string,
  patch: Partial<AcquireSettings>,
): void {
  const next = { ...readSettings(db, tableId), ...patch };
  db.prepare(
    `UPDATE acquire_tables SET mode = ?, secret_holdings = ?
      WHERE table_id = ?`,
  ).run(next.mode, next.secretHoldings ? 1 : 0, tableId);
}
