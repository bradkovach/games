/*
 * Editor playground for `defineGame`. Open this file and try:
 *  - hover `game`, `game.view`, `game.dispatch` (inferred types);
 *  - F12 on `handlers.placeTile` / `reducers.tilePlaced` (go to
 *    definition), Shift+F12 on a command/event type (references);
 *  - F2 on an event type name in `events.schema.ts` (rename must
 *    reach the reducer key);
 *  - autocomplete inside `game.view('')`, `type: ''` and `.on({})`;
 *  - uncomment a `@ts-expect-error` line to read the error message.
 * It is also a spec, so the type assertions run in `ng test`.
 */
import { acquireGame } from '../lib/game/game';

const settings = {
  mode: 'classic',
  secretHoldings: false,
} as const;
const players = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
];

describe('defineGame types', () => {
  it('infers create args from `initial`', () => {
    expectTypeOf(acquireGame.create).parameter(0).toEqualTypeOf<
      [
        settings: {
          mode: 'classic' | 'tycoon';
          secretHoldings: boolean;
        },
        players: { id: string; name: string }[],
      ]
    >();
    // Compile-time only: never invoked.
    void (() => {
      // @ts-expect-error settings and players are required
      acquireGame.create([], { random: Math.random });
    });
  });

  it('infers view args and results', () => {
    const game = acquireGame.create([settings, players], {
      random: Math.random,
    });
    expectTypeOf(game.view('public').bagCount).toBeNumber();
    expectTypeOf(game.view('player', 'a').me.cash).toBeNumber();
    expectTypeOf(game.view('events', null)).toBeArray();
    void (() => {
      // @ts-expect-error `player` needs a viewer
      game.view('player');
      // @ts-expect-error `public` takes no args
      game.view('public', 'a');
      // @ts-expect-error no such view
      game.view('board');
    });
  });

  it('types commands by their input shape', () => {
    const game = acquireGame.create([settings, players], {
      random: Math.random,
    });
    void (() => {
      game.dispatch('a', {
        type: 'placeTile',
        tile: '1A',
      });
      game.dispatch('a', { type: 'endTurn' });
      game.dispatch('a', {
        // @ts-expect-error unknown command type
        type: 'nope',
      });
      game.dispatch(
        'a',
        // @ts-expect-error placeTile needs a tile
        {
          type: 'placeTile',
        },
      );
    });
  });
});
