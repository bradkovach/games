import type { z } from 'zod';

/** What a handler sees while it decides what a command does. */
export interface CommandContext<
  State,
  Event,
> extends EmitContext<State, Event> {
  readonly playerId: string;
}

export type CommandHandlers<
  State,
  Command extends Tagged,
  Event,
> = {
  [K in Command['type']]: (
    ctx: CommandContext<State, Event>,
    command: Extract<Command, { type: K }>,
  ) => void;
};

/** Input type of a schema's command union. */
export type CommandInput<C extends z.ZodType> = z.input<C>;

export interface CreateOptions {
  random: RandomSource;
}

/** Result of `dispatch`: the events appended, or why it was refused. */
export type Decision<Event> =
  { error: string; ok: false } | { events: Event[]; ok: true };

/** Working state plus the means to append events to it. */
export interface EmitContext<State, Event> {
  /** Appends `event` and applies its reducer immediately. */
  emit(event: Event): void;
  readonly random: RandomSource;
  /** Reflects every event emitted so far. */
  readonly state: State;
}

export type EventReducers<State, Event extends Tagged> = {
  [K in Event['type']]: (
    state: State,
    event: Extract<Event, { type: K }>,
  ) => State;
};

/** Returns a float in [0, 1). Supplied by the host, never by the game. */
export type RandomSource = () => number;

export interface Snapshot<State, Event> {
  readonly events: readonly Event[];
  readonly state: State;
}

/** Anything with a `type` discriminator: commands and events. */
export interface Tagged {
  readonly type: string;
}

export type ViewArgs<F> = F extends (
  snapshot: never,
  ...args: infer Args
) => unknown
  ? Args
  : never;

/** A view is a pure function of the game so far plus its own args. */
export type ViewFunction<State, Event> = (
  snapshot: Snapshot<State, Event>,
  // Parameters are contravariant, so `any` is what lets views declare their own.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...args: any[]
) => unknown;

export type ViewMap<State, Event> = Record<
  string,
  ViewFunction<State, Event>
>;
