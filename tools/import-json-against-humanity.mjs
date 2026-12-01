/**
 * Import streaming JSON into local DB
 *
 * generally used with curl and jq
 * @example curl -sSL 'https://raw.githubusercontent.com/FireRat666/Json-Against-Humanity/refs/heads/latest/cah-all-full.json' \
 *  | jq -c '.[]|select(.name == "CAH Main Deck: US v3.0")' \
 *  | node tools/import-json-against-humanity.mjs --db data/acquire/acquire.db --truncate
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import readline from 'node:readline';
import { z } from 'zod';

// each incoming line is a JSON object to import
const WhiteCard = z.object({
  pack: z.coerce.number(),
  text: z.string(),
});

const BlackCard = z.object({
  draw: z.number().min(1).optional(),
  pack: z.coerce.number(),
  text: z.string(),
});

const Deck = z.object({
  name: z.string(),
  sheetName: z.string(),
  black: BlackCard.array(),
  mechanic: z.number().array(),
  official: z.boolean().default(false),
  white: WhiteCard.array(),
});

const convertPlaceholders = (text) => {
  // json against humanitiy uses a single _ for blanks
  // the prompts engine uses c# style {0}, {1}, etc.
  // every _ should be replaced with {0}, {1}, etc.
  let i = 0;
  return text.replace(/_/g, () => `{${i++}}`);
};

const jsonParse = (s) => {
  try {
    return JSON.parse(s);
  } catch (error) {
    throw Error('Unable to parse JSON: ' + s.slice(0, 20), {
      cause: error,
    });
  }
};

const main = async (args) => {
  const dryRun = args.includes('--dry-run');
  const truncateTables = args.includes('--truncate');
  const dbFile = args[args.indexOf('--db') + 1];
  if (!dbFile) {
    throw new Error('No db file specified');
  }

  if (!fs.existsSync(dbFile)) {
    throw new Error('DB file not found');
  }

  // parse --db <path to sqlite db> from args
  const db = new Database(dbFile);
  if (!dryRun && truncateTables) {
    db.exec('DELETE FROM prompts_cards').exec(
      'DELETE FROM prompts_decks',
    );
  }

  const rl = readline.createInterface({ input: process.stdin });
  try {
    // prepared statements
    const stmt_deck = db.prepare(
      `INSERT INTO prompts_decks (title, attribution)
        VALUES (?, ?)`,
    );
    const stmt_card = db.prepare(
      `INSERT INTO prompts_cards (deck_id, type, text)
         VALUES (?, ?, ?)`,
    );
    const insertDeck = db.transaction((deck) => {
      const deck_id = Number(
        stmt_deck.run(deck.name, deck.sheetName).lastInsertRowid,
      );
      const card_ids = [
        ...deck.black.map((b) => ({
          type: 'prompt',
          text: convertPlaceholders(b.text),
        })),
        ...deck.white.map((w) => ({
          type: 'response',
          text: w.text,
        })),
      ].map(
        ({ type, text }) =>
          stmt_card.run(deck_id, type, text).lastInsertRowid,
      );

      if (dryRun) {
        throw Error('--dry-run: inserted ' + card_ids.length);
      }

      return { card_ids, deck_id, deck };
    });

    for await (const line of rl) {
      if (!line) {
        continue;
      }

      await Promise.resolve(line)
        .then(jsonParse)
        .then(Deck.parse)
        .then(insertDeck)
        .then(({ card_ids, deck, deck_id }) => {
          console.log(`#${deck_id}: ${deck.name}`);
          console.log('  '.concat(`+ ${card_ids.length} cards`));
        })
        .catch((e) =>
          console.error(
            '  '.concat(
              e instanceof Error ? e.message : 'error',
            ),
          ),
        );
    }
  } catch (e) {
    console.error(e);
  } finally {
    rl.close();
    db.close();
  }
};
main(process.argv.slice(2));
