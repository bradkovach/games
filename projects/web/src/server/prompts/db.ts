import type {
  GameEvent,
  GameSettings,
} from '@bradkovach/engines/game-of-prompts';
import type Database from 'better-sqlite3';

import type {
  DeckCard,
  DeckSummary,
} from '../../shared/prompts';

import core from './data/core-ca.json';

/** The prompts game's extension of `tables`, its decks and its log. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS prompts_decks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    attribution TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS prompts_cards (
    id INTEGER PRIMARY KEY,
    deck_id INTEGER NOT NULL
      REFERENCES prompts_decks(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('prompt', 'response')),
    text TEXT NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS prompts_cards_deck
    ON prompts_cards (deck_id);
  CREATE TABLE IF NOT EXISTS prompts_tables (
    table_id TEXT PRIMARY KEY REFERENCES tables(id) ON DELETE CASCADE,
    hand_size INTEGER NOT NULL,
    rando INTEGER NOT NULL,
    win_score INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS prompts_table_decks (
    table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    deck_id INTEGER NOT NULL
      REFERENCES prompts_decks(id) ON DELETE CASCADE,
    PRIMARY KEY (table_id, deck_id)
  );
  CREATE TABLE IF NOT EXISTS prompts_events (
    table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    event_json TEXT NOT NULL,
    PRIMARY KEY (table_id, seq)
  );
`;

interface SettingsRow {
  hand_size: number;
  rando: number;
  win_score: number;
}

export function addCards(
  db: Database.Database,
  deckId: number,
  type: DeckCard['type'],
  texts: readonly string[],
): void {
  const insert = db.prepare(
    `INSERT INTO prompts_cards (deck_id, type, text)
      VALUES (?, ?, ?)`,
  );
  db.transaction(() => {
    for (const text of texts) {
      insert.run(deckId, type, text);
    }
  })();
}

export function appendEvents(
  db: Database.Database,
  tableId: string,
  fromSeq: number,
  events: readonly GameEvent[],
): void {
  const insert = db.prepare(
    `INSERT INTO prompts_events (table_id, seq, event_json)
      VALUES (?, ?, ?)`,
  );
  db.transaction(() => {
    events.forEach((event, i) =>
      insert.run(tableId, fromSeq + i, JSON.stringify(event)),
    );
  })();
}

export function cardTexts(
  db: Database.Database,
  ids: readonly number[],
): Record<number, string> {
  const out: Record<number, string> = {};
  const select = db.prepare<[number], { text: string }>(
    'SELECT text FROM prompts_cards WHERE id = ?',
  );
  for (const id of new Set(ids)) {
    const row = select.get(id);
    if (row) {
      out[id] = row.text;
    }
  }
  return out;
}

export function createDeck(
  db: Database.Database,
  title: string,
  attribution: string,
): number {
  return Number(
    db
      .prepare(
        'INSERT INTO prompts_decks (title, attribution) VALUES (?, ?)',
      )
      .run(title, attribution).lastInsertRowid,
  );
}

export function deckCards(
  db: Database.Database,
  deckId: number,
): DeckCard[] {
  const rows = db
    .prepare(
      `SELECT id, type, text, retired FROM prompts_cards
        WHERE deck_id = ? ORDER BY type DESC, id`,
    )
    .all(deckId) as {
    type: DeckCard['type'];
    id: number;
    retired: number;
    text: string;
  }[];
  return rows.map((r) => ({ ...r, retired: r.retired === 1 }));
}

export function insertSettings(
  db: Database.Database,
  tableId: string,
  settings: GameSettings,
): void {
  db.prepare(
    `INSERT INTO prompts_tables
      (table_id, hand_size, rando, win_score) VALUES (?, ?, ?, ?)`,
  ).run(
    tableId,
    settings.handSize,
    settings.rando ? 1 : 0,
    settings.winScore,
  );
  setDecks(db, tableId, settings.deckIds);
}

export function listDecks(db: Database.Database): DeckSummary[] {
  return db
    .prepare(
      `SELECT d.id, d.title, d.attribution,
          COALESCE(SUM(c.type = 'prompt' AND c.retired = 0), 0)
            AS prompts,
          COALESCE(SUM(c.type = 'response' AND c.retired = 0), 0)
            AS responses
        FROM prompts_decks d
        LEFT JOIN prompts_cards c ON c.deck_id = d.id
        GROUP BY d.id ORDER BY d.id`,
    )
    .all() as DeckSummary[];
}

export function listEvents(
  db: Database.Database,
  tableId: string,
): GameEvent[] {
  const rows = db
    .prepare(
      `SELECT event_json FROM prompts_events
        WHERE table_id = ? ORDER BY seq`,
    )
    .all(tableId) as { event_json: string }[];
  return rows.map(
    (row) => JSON.parse(row.event_json) as GameEvent,
  );
}

export function migrate(db: Database.Database): void {
  db.exec(SCHEMA);
  const { n } = db
    .prepare('SELECT COUNT(*) AS n FROM prompts_decks')
    .get() as { n: number };
  if (n === 0) {
    db.transaction(() => {
      const id = createDeck(db, core.title, core.attribution);
      addCards(db, id, 'prompt', core.prompts);
      addCards(db, id, 'response', core.responses);
    })();
  }
}

/** Live card ids of the table's decks, in a stable order. */
export function readPiles(
  db: Database.Database,
  deckIds: readonly number[],
): { promptIds: number[]; responseIds: number[] } {
  const chosen = deckIds.length
    ? deckIds
    : (
        db.prepare('SELECT id FROM prompts_decks').all() as {
          id: number;
        }[]
      ).map((d) => d.id);
  const select = db.prepare(
    `SELECT id FROM prompts_cards
      WHERE deck_id = ? AND type = ? AND retired = 0 ORDER BY id`,
  );
  const ids = (type: DeckCard['type']) =>
    [...new Set(chosen)]
      .sort((a, b) => a - b)
      .flatMap((deck) =>
        (select.all(deck, type) as { id: number }[]).map(
          (r) => r.id,
        ),
      );
  return {
    promptIds: ids('prompt'),
    responseIds: ids('response'),
  };
}

export function readSettings(
  db: Database.Database,
  tableId: string,
): GameSettings {
  const row = db
    .prepare(
      `SELECT p.hand_size, p.rando, p.win_score FROM tables t
        JOIN prompts_tables p ON t.id = p.table_id
        WHERE t.id = ?`,
    )
    .get(tableId) as SettingsRow | undefined;
  if (!row) {
    throw new Error('Table not found');
  }
  const decks = db
    .prepare(
      `SELECT deck_id FROM prompts_table_decks
        WHERE table_id = ? ORDER BY deck_id`,
    )
    .all(tableId) as { deck_id: number }[];
  return {
    deckIds: decks.map((d) => d.deck_id),
    handSize: row.hand_size,
    rando: row.rando === 1,
    winScore: row.win_score,
  };
}

export function setCardRetired(
  db: Database.Database,
  cardId: number,
  retired: boolean,
): boolean {
  return (
    db
      .prepare(
        'UPDATE prompts_cards SET retired = ? WHERE id = ?',
      )
      .run(retired ? 1 : 0, cardId).changes > 0
  );
}

export function updateDeck(
  db: Database.Database,
  deckId: number,
  patch: { title?: string; attribution?: string },
): boolean {
  const row = db
    .prepare(
      'SELECT title, attribution FROM prompts_decks WHERE id = ?',
    )
    .get(deckId) as
    undefined | { title: string; attribution: string };
  if (!row) {
    return false;
  }
  const next = { ...row, ...patch };
  db.prepare(
    'UPDATE prompts_decks SET title = ?, attribution = ? WHERE id = ?',
  ).run(next.title, next.attribution, deckId);
  return true;
}

export function updateSettings(
  db: Database.Database,
  tableId: string,
  patch: Partial<GameSettings>,
): void {
  const next = { ...readSettings(db, tableId), ...patch };
  db.prepare(
    `UPDATE prompts_tables
      SET hand_size = ?, rando = ?, win_score = ?
      WHERE table_id = ?`,
  ).run(
    next.handSize,
    next.rando ? 1 : 0,
    next.winScore,
    tableId,
  );
  if (patch.deckIds) {
    setDecks(db, tableId, patch.deckIds);
  }
}

function setDecks(
  db: Database.Database,
  tableId: string,
  deckIds: readonly number[],
): void {
  const exists = db.prepare(
    'SELECT 1 FROM prompts_decks WHERE id = ?',
  );
  const insert = db.prepare(
    `INSERT OR IGNORE INTO prompts_table_decks (table_id, deck_id)
      VALUES (?, ?)`,
  );
  db.transaction(() => {
    db.prepare(
      'DELETE FROM prompts_table_decks WHERE table_id = ?',
    ).run(tableId);
    for (const id of deckIds) {
      if (!exists.get(id)) {
        throw new Error(`No deck ${id}`);
      }
      insert.run(tableId, id);
    }
  })();
}
