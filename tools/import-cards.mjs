#!/usr/bin/env node
// Turns OCR output of the print-and-cut PDF into a deck JSON.
//
//   pdftoppm -r 200 -gray -png CAH_MainGame_CA.pdf p
//   docker run --rm --user $(id -u):$(id -g) --entrypoint sh \
//     -v "$PWD:/work" -w /work jitesoft/tesseract-ocr \
//     -c 'for f in p-*.png; do tesseract $f ${f%.png} --psm 6 tsv; done'
//   node tools/import-cards.mjs <dir with p-*.tsv> <out.json>
//
// The sheet is a 4x5 grid per page (at 200 dpi). Output still needs
// a human pass: OCR drops blanks and misreads the odd word.
import {
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error('usage: import-cards.mjs <ocr dir> <out.json>');
  process.exit(1);
}

const X0 = 54;
const Y0 = 106;
const CELL = 396.5;
const BRAND = /cards|against|humanity/i;

const cards = [];
for (const file of readdirSync(dir)
  .filter((f) => /^p-\d+\.tsv$/.test(f))
  .sort()) {
  const rows = readFileSync(join(dir, file), 'utf8')
    .split('\n')
    .slice(1)
    .map((l) => l.split('\t'))
    .filter(
      (c) => c.length === 12 && c[0] === '5' && c[11].trim(),
    );
  const cells = new Map();
  for (const c of rows) {
    const [left, top, width, height] = c
      .slice(6, 10)
      .map(Number);
    const col = Math.floor((left + width / 2 - X0) / CELL);
    const row = Math.floor((top + height / 2 - Y0) / CELL);
    if (col < 0 || col > 3 || row < 0 || row > 4) continue;
    const key = row * 4 + col;
    const line = `${c[2]}.${c[3]}.${c[4]}`;
    const cell = cells.get(key) ?? new Map();
    cell.set(line, [...(cell.get(line) ?? []), c[11]]);
    cells.set(key, cell);
  }
  for (const key of [...cells.keys()].sort((a, b) => a - b)) {
    const lines = [...cells.get(key).values()]
      .map((w) => w.join(' '))
      .filter((l) => !BRAND.test(l));
    if (lines.length === 0) continue;
    cards.push({
      page: Number(file.slice(2, 4)),
      raw: lines.join(' '),
    });
  }
}
writeFileSync(out, JSON.stringify(cards, null, 1));
console.log(`${cards.length} cells`);
