import { defineGame, ensure } from '@bradkovach/engines';

import type {
  AcquireSettings,
  PlayerInfo,
  TileAddress,
} from '../schemas';

import { seatsFrom } from '../rules';
import { Commands, Events } from '../schemas';
import { initialState, remainingTiles } from '../state';
import { compareTiles } from '../tiles';
import { type AcquireState } from '../types';
import { playerView, publicView, redactEvent } from '../views';
import { handlers } from './handlers';
import { dealHands, requireTurn, setPhase } from './helpers';
import { reducers } from './reducers';

/** Acquire as a `defineGame` definition. */
export const acquireGame = defineGame({
  commands: Commands.Any,
  events: Events.Any,
  initial: (
    settings: AcquireSettings,
    players: PlayerInfo[],
  ): AcquireState => ({ ...initialState(), players, settings }),
})
  .reduce(reducers)
  .on(handlers, { before: requireTurn })
  .setup((out, settings, players) => {
    ensure(
      players.length >= 2 && players.length <= 6,
      'Acquire needs 2-6 players',
    );
    out.emit({ type: 'gameStarted', players, settings });
    const starts: { playerId: string; tile: TileAddress }[] = [];
    for (const { id } of players) {
      const pile = remainingTiles(out.state);
      const tile = pile[Math.floor(out.random() * pile.length)];
      starts.push({ playerId: id, tile });
      out.emit({
        type: 'turnStarted',
        playerId: id,
        tile,
      });
    }
    const first = [...starts].sort((a, b) =>
      compareTiles(a.tile, b.tile),
    )[0].playerId;
    const order = seatsFrom(out.state, first);
    out.emit({ type: 'gamePlayerOrderSet', order });
    dealHands(out, order);
    setPhase(out, { kind: 'placeTile', playerId: first });
  })
  .recover((events): [AcquireSettings, PlayerInfo[]] => {
    const started = events.find((e) => e.type === 'gameStarted');
    ensure(started, 'Log has no gameStarted event');
    return [started.settings, started.players];
  })
  .views({
    events: ({ events }, viewer: null | string) =>
      events.map((event) => redactEvent(event, viewer)),
    player: ({ state }, playerId: string) =>
      playerView(state, playerId),
    public: ({ state }) => publicView(state),
  })
  .build();
