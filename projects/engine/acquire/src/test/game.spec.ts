import { acquireGame } from '../lib/game/game';
import { availableChains } from '../lib/rules';
import { Commands } from '../lib/schemas';
import { activeChains } from '../lib/state';
import { type AcquireState } from '../lib/types';
import {
  playerView,
  publicView,
  redactEvent,
} from '../lib/views';

/** Picks a plausible command for whoever the phase waits for. */
function nextMove(state: AcquireState, random: () => number) {
  const { phase } = state;
  if (phase.kind === 'notStarted' || phase.kind === 'gameOver') {
    return null;
  }
  const me = playerView(state, phase.playerId).me;
  let command: Commands.AnyInput;
  switch (phase.kind) {
    case 'buyStock': {
      if (
        publicView(state).canDeclareEnd &&
        !state.endDeclared
      ) {
        command = { type: 'declareEnd' };
        break;
      }
      const chain = pick(activeChains(state), random);
      command = {
        type: 'endTurn',
        purchases: chain
          ? { [chain]: Math.floor(random() * 4) }
          : {},
      };
      break;
    }
    case 'chooseAcquired':
    case 'chooseSurvivor':
      command = {
        type: phase.kind,
        chain: pick(phase.candidates, random),
      };
      break;
    case 'disposeStock': {
      const owned = me.stock[phase.acquired];
      const trade = Math.min(
        Math.floor((owned * random()) / 2) * 2,
        state.bank[phase.survivor] * 2,
      );
      command = {
        type: 'disposeStock',
        sell: Math.floor((owned - trade) * random()),
        trade,
      };
      break;
    }
    case 'foundChain':
      command = {
        type: 'foundChain',
        chain: pick(availableChains(state), random),
      };
      break;
    case 'placeTile': {
      const playable = me.hand.filter(
        (t) => t.status === 'playable',
      );
      command =
        playable.length > 0
          ? {
              type: 'placeTile',
              tile: pick(playable, random).tile,
            }
          : { type: 'passPlacement' };
      break;
    }
  }
  return { playerId: phase.playerId, command };
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

/** Plays a seeded bot game to its end. */
function playOut(seed: number) {
  const players = Array.from(
    { length: 2 + (seed % 5) },
    (_, i) => ({ id: `p${i}`, name: `P${i}` }),
  );
  const settings = {
    mode: seed % 2 ? ('classic' as const) : ('tycoon' as const),
    secretHoldings: seed % 3 === 0,
  };
  const bot = seeded(seed * 101);
  const game = acquireGame.create([settings, players], {
    random: seeded(seed),
  });
  for (
    let steps = 0;
    game.state.phase.kind !== 'gameOver' && steps < 5000;
    steps++
  ) {
    const move = nextMove(game.state, bot)!;
    if (!game.dispatch(move.playerId, move.command).ok) {
      game.dispatch(move.playerId, { type: 'endTurn' });
    }
  }
  return { game, players };
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('acquireGame', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`replays seed ${seed} deterministically`, () => {
      const { game, players } = playOut(seed);
      expect(game.state.phase.kind).toBe('gameOver');
      expect(playOut(seed).game.events).toEqual(game.events);

      const restored = acquireGame.restore(game.events, {
        random: seeded(0),
      });
      expect(restored.state).toEqual(game.state);
      expect(restored.view('public')).toEqual(
        game.view('public'),
      );
      for (const { id } of players) {
        expect(restored.view('player', id)).toEqual(
          game.view('player', id),
        );
      }
      expect(game.view('events', 'p0')).toEqual(
        game.events.map((e) => redactEvent(e, 'p0')),
      );
    });
  }

  it('refuses commands out of turn and from invalid input', () => {
    const players = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ];
    const game = acquireGame.create(
      [{ mode: 'classic', secretHoldings: false }, players],
      { random: seeded(9) },
    );
    const before = game.events.length;
    const waiting = game.state.phase;
    const other =
      waiting.kind !== 'notStarted' &&
      waiting.kind !== 'gameOver' &&
      waiting.playerId === 'a'
        ? 'b'
        : 'a';
    expect(game.dispatch(other, { type: 'endTurn' })).toEqual({
      error: 'It is not your turn',
      ok: false,
    });
    expect(
      game.dispatch('a', { type: 'nope' } as never).ok,
    ).toBe(false);
    expect(game.events).toHaveLength(before);
  });

  it('notifies subscribers of committed events only', () => {
    const game = acquireGame.create(
      [
        { mode: 'classic', secretHoldings: false },
        [
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B' },
        ],
      ],
      { random: seeded(10) },
    );
    const seen: number[] = [];
    game.subscribe((events) => seen.push(events.length));
    game.dispatch('a', { type: 'nope' } as never);
    expect(seen).toEqual([]);
    const move = nextMove(game.state, seeded(1))!;
    const result = game.dispatch(move.playerId, move.command);
    expect(result.ok).toBe(true);
    expect(seen).toHaveLength(1);
  });
});
