import {
  type Context,
  decide,
  startGame,
  type StartInput,
} from './decide';
import { type GameEvent } from './schemas';
import { apply, type GameState, initialState } from './state';
import { playerView, publicView } from './views';

/** Event-sourced game: state is always `events.reduce(apply)`. */
export class Game {
  get events(): readonly GameEvent[] {
    return this.log;
  }
  get state(): GameState {
    return this.current;
  }

  private current: GameState = initialState();
  private readonly log: GameEvent[] = [];

  constructor(
    events: readonly GameEvent[] = [],
    private readonly context: Context,
  ) {
    this.append(events);
  }

  /** Applies a player command; returns the new events. */
  dispatch(playerId: string, command: unknown): GameEvent[] {
    const result = decide(
      this.current,
      playerId,
      command,
      this.context,
    );
    if (!result.ok) {
      throw new Error(result.error);
    }
    this.append(result.events);
    return result.events;
  }

  playerView(playerId: string) {
    return playerView(this.current, this.context, playerId);
  }

  publicView() {
    return publicView(this.current, this.context);
  }

  start(input: StartInput): GameEvent[] {
    if (this.log.length > 0) {
      throw new Error('Game already started');
    }
    const events = startGame(input, this.context);
    this.append(events);
    return events;
  }

  private append(events: readonly GameEvent[]): void {
    for (const event of events) {
      this.log.push(event);
      this.current = apply(this.current, event);
    }
  }
}
