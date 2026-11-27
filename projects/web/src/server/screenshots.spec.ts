import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { findScreenshots } from './screenshots';

describe('findScreenshots', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'shots-'));
  });

  afterEach(() =>
    rmSync(root, { force: true, recursive: true }),
  );

  it('lists images per game as absolute URLs, sorted', () => {
    const dir = join(root, 'screenshots', 'acquire');
    mkdirSync(dir, { recursive: true });
    for (const f of [
      'b.png',
      'a board.JPG',
      'c.jpeg',
      'x.txt',
    ]) {
      writeFileSync(join(dir, f), '');
    }
    const found = findScreenshots(
      [undefined, join(root, 'missing'), root],
      ['acquire', 'prompts'],
      'https://games.test/',
    );
    expect(found.get('acquire')).toEqual([
      'https://games.test/screenshots/acquire/a%20board.JPG',
      'https://games.test/screenshots/acquire/b.png',
      'https://games.test/screenshots/acquire/c.jpeg',
    ]);
    expect(found.get('prompts')).toEqual([]);
  });

  it('returns empty lists without a screenshots folder', () => {
    const found = findScreenshots(
      [root],
      ['acquire'],
      'http://x',
    );
    expect(found.get('acquire')).toEqual([]);
  });
});
