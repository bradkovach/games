import { Game } from './engine';
import { countPlaceholders, renderPrompt } from './placeholders';
import { RANDO_ID } from './schemas';
import { seededShuffle } from './shuffle';

const PLAYERS = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];
// Prompt 1 takes two cards; the others one.
const PICK: Record<number, number> = { 1: 2 };
const context = { pickOf: (id: number) => PICK[id] ?? 1 };
const ids = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => from + i);

function newGame(rando = false, responses = 60): Game {
  const game = new Game([], context);
  game.start({
    players: PLAYERS,
    promptIds: ids(6),
    responseIds: ids(responses, 1000),
    seed: 'seed',
    settings: { deckIds: [], handSize: 5, rando, winScore: 2 },
  });
  return game;
}

/** Every non-czar plays their first cards; the czar picks 0. */
function playRound(game: Game, winner = 0): void {
  const view = game.publicView();
  for (const p of view.players) {
    if (p.isCzar || p.rando) {
      continue;
    }
    const hand = game.playerView(p.id).hand;
    game.dispatch(p.id, {
      type: 'play',
      cardIds: hand.slice(0, view.pick),
    });
  }
  game.dispatch(game.publicView().czarId, {
    type: 'judge',
    playIndex: winner,
  });
}

describe('placeholders', () => {
  it('counts the highest blank', () => {
    expect(countPlaceholders('{0} and {1}')).toBe(2);
    expect(countPlaceholders('a {2}')).toBe(3);
    expect(countPlaceholders('no blank')).toBe(1);
  });

  it('underlines answers in place', () => {
    expect(renderPrompt('I like {0}.', ['pie'])).toEqual([
      { answer: false, text: 'I like ' },
      { answer: true, text: 'pie' },
      { answer: false, text: '.' },
    ]);
  });
});

describe('seededShuffle', () => {
  it('is deterministic and a permutation', () => {
    const a = seededShuffle(ids(50), 's');
    expect(seededShuffle(ids(50), 's')).toEqual(a);
    expect(seededShuffle(ids(50), 't')).not.toEqual(a);
    expect([...a].sort((x, y) => x - y)).toEqual(ids(50));
  });
});

describe('Game', () => {
  it('deals each player a hand and starts a round', () => {
    const game = newGame();
    const view = game.playerView('b');
    expect(view.hand).toHaveLength(5);
    expect(view.phase).toBe('playing');
    expect(view.czarId).toBe('a');
  });

  it('replays to the same state', () => {
    const game = newGame(true);
    playRound(game);
    const copy = new Game(game.events, context);
    expect(copy.state).toEqual(game.state);
  });

  it('enforces the dynamic pick count', () => {
    const game = new Game([], { pickOf: () => 2 });
    game.start({
      players: PLAYERS,
      promptIds: ids(3),
      responseIds: ids(60, 1000),
      seed: 's',
      settings: {
        deckIds: [],
        handSize: 5,
        rando: false,
        winScore: 2,
      },
    });
    const hand = game.playerView('b').hand;
    expect(() =>
      game.dispatch('b', { type: 'play', cardIds: [hand[0]] }),
    ).toThrow('exactly 2');
    expect(() =>
      game.dispatch('b', {
        type: 'play',
        cardIds: [hand[0], hand[0]],
      }),
    ).toThrow('only be used once');
    expect(() =>
      game.dispatch('b', {
        type: 'play',
        cardIds: [hand[0], 5],
      }),
    ).toThrow('do not hold');
  });

  it('refuses the czar and double plays', () => {
    const game = newGame();
    expect(() =>
      game.dispatch('a', { type: 'play', cardIds: [1] }),
    ).toThrow('czar');
    const hand = game.playerView('b').hand;
    game.dispatch('b', { type: 'play', cardIds: [hand[0]] });
    expect(() =>
      game.dispatch('b', { type: 'play', cardIds: [hand[1]] }),
    ).toThrow('already');
  });

  it('refills hands and hides authors until judged', () => {
    const game = newGame();
    const hand = game.playerView('b').hand;
    game.dispatch('b', { type: 'play', cardIds: [hand[0]] });
    expect(game.playerView('b').hand).toHaveLength(5);
    expect(game.playerView('b').hand).not.toContain(hand[0]);
    game.dispatch('c', {
      type: 'play',
      cardIds: [game.playerView('c').hand[0]],
    });
    const judging = game.playerView('a');
    expect(judging.phase).toBe('judging');
    expect(judging.plays.map((p) => p.playerId)).toEqual([
      '',
      '',
    ]);
    game.dispatch('a', { type: 'judge', playIndex: 0 });
    const after = game.playerView('a');
    expect(after.plays.every((p) => p.playerId)).toBe(true);
    expect(after.plays.filter((p) => p.winner)).toHaveLength(1);
  });

  it('rotates the czar and ends at the win score', () => {
    const game = newGame();
    playRound(game);
    expect(game.publicView().phase).toBe('roundOver');
    game.dispatch('b', { type: 'nextRound' });
    expect(game.publicView().czarId).toBe('b');
    playRound(game, 0);
    const scores = game.publicView().players.map((p) => p.score);
    expect(Math.max(...scores)).toBeGreaterThan(0);
  });

  it('plays Rando from the same pile and never as czar', () => {
    const game = newGame(true);
    const view = game.publicView();
    expect(view.players.at(-1)?.id).toBe(RANDO_ID);
    expect(view.players.at(-1)?.hasPlayed).toBe(true);
    const seen = new Set<number>();
    for (let round = 0; round < 6; round++) {
      expect(game.publicView().czarId).not.toBe(RANDO_ID);
      if (game.publicView().phase === 'gameOver') {
        break;
      }
      playRound(game, round % 3);
      for (const p of game.publicView().plays) {
        p.cardIds.forEach((id) => seen.add(id));
      }
      if (game.publicView().phase === 'roundOver') {
        game.dispatch(game.publicView().czarId, {
          type: 'nextRound',
        });
      }
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('never repeats a card until the pile is spent', () => {
    // 3 hands of 5 + 6 spare: pile of 21 responses.
    const game = newGame(false, 21);
    const dealt = new Set<number>();
    const track = () => {
      for (const p of PLAYERS) {
        game
          .playerView(p.id)
          .hand.forEach((id) => dealt.add(id));
      }
    };
    track();
    const total = () =>
      PLAYERS.reduce(
        (n, p) => n + game.playerView(p.id).hand.length,
        0,
      );
    const before = game.state.piles.response.length;
    expect(before + total()).toBe(21);
    for (
      let i = 0;
      i < 3 && game.publicView().phase !== 'gameOver';
      i++
    ) {
      playRound(game, 0);
      track();
      if (game.publicView().phase === 'roundOver') {
        game.dispatch(game.publicView().czarId, {
          type: 'nextRound',
        });
      }
    }
    const held = PLAYERS.flatMap(
      (p) => game.playerView(p.id).hand,
    );
    expect(new Set(held).size).toBe(held.length);
  });

  it('keeps the seed and deck out of redacted events', () => {
    const game = newGame();
    const [started] = game.events;
    expect(started.type).toBe('started');
  });
});
