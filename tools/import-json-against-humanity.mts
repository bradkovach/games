/**
 * Import streaming JSON into local DB
 *
 * generally used with curl and jq
 * @example curl ... | jq '.[]' | tsx tools/import-json-against-humanity.mts --db path/to/sqlite/db
 *
 */
import fs from 'node:fs';
import { z } from 'zod';

// each incoming line is a JSON object to import
const WhiteCard = z.object({
  pack: z.coerce.number(),
  text: z.string(),
});

const BlackCard = z.object({
  pack: z.coerce.number(),
  text: z.string(),
  draw: z.number().min(1).optional(),
});

const Deck = z.object({
  name: z.string(),
  sheetName: z.string(),
  mechanic: z.number().array(),
  official: z.boolean().default(false),
  black: BlackCard.array(),
  white: WhiteCard.array(),
});
type Deck = z.infer<typeof Deck>;

const DbDeck = z.object({
  id: z.number(),
  title: z.string(),
  attribution: z.string(),
});

const convertPlaceholders = (text: string) => {
  // json against humanitiy uses a single _ for blanks
  // the prompts engine uses c# style {0}, {1}, etc.
  // every _ should be replaced with {0}, {1}, etc.
  let i = 0;
  return text.replace(/_/g, () => `{${i++}}`);
};

// std in should parse as a stream of Deck objects
import Database from 'better-sqlite3';
import readline from 'readline';
const main = async (args: string[]) => {
  const dryRun = args.includes('--dry-run');
  const emptyTables = args.includes('--empty-tables');
  const dbFile = args[args.indexOf('--db') + 1];
  if (!dbFile) throw new Error('No db file specified');

  if (!fs.existsSync(dbFile))
    throw new Error('DB file not found');

  // parse --db <path to sqlite db> from args
  const db = new Database(dbFile);
  if (emptyTables) {
    db.exec('DELETE FROM prompts_cards').exec(
      `DELETE FROM prompts_decks`,
    );
  }

  const rl = readline.createInterface({ input: process.stdin });
  try {
    // prepared statements
    const stmt_deck = db.prepare<[string, string]>(
      'INSERT INTO prompts_decks (title, attribution) VALUES (?, ?)',
    );
    const stmt_card = db.prepare<
      [number, 'prompt' | 'response', string]
    >(
      `INSERT INTO prompts_cards (deck_id, type, text)
      VALUES (?, ?, ?)`,
    );

    const insertDeck = db.transaction((deck: Deck) => {
      const deck_id = Number(
        stmt_deck.run(deck.name, deck.sheetName).lastInsertRowid,
      );
      const card_ids = [
        ...deck.black.map((b) => ({
          text: convertPlaceholders(b.text),
          type: 'prompt' as const,
        })),
        ...deck.white.map((w) => ({
          text: w.text,
          type: 'response' as const,
        })),
      ].map(
        ({ text, type }) =>
          stmt_card.run(deck_id, type, text).lastInsertRowid,
      );

      if (dryRun)
        throw Error('--dry-run: inserted ' + card_ids.length);

      return { deck_id, card_ids };
    });

    for await (const line of rl) {
      if (!line) continue;
      const deck = Deck.parse(JSON.parse(line));
      console.log(deck.name);

      try {
        const { deck_id, card_ids } = insertDeck(deck);
        console.log(
          '  '.concat(
            `+ Deck #${deck_id}: ${card_ids.length} cards`,
          ),
        );
      } catch (e: unknown) {
        console.error(
          '  ' +
            (e instanceof Error
              ? e.message
              : `halted at ${deck.name}`),
        );
      }
    }
  } catch (e) {
    console.error(e);
  } finally {
    rl.close();
    db.close();
  }
};
main(process.argv.slice(2));
