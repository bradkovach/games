import type { z } from 'zod';

import type {
  CommandContext,
  CommandHandlers,
  CreateOptions,
  Decision,
  EmitContext,
  EventReducers,
  RandomSource,
  Snapshot,
  Tagged,
  ViewArgs,
  ViewMap,
} from './types';

import { RuleError } from './helpers';

/** Everything `defineGame` collects; stored on the definition. */
export interface GameParts<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
  Views extends ViewMap<State, Event>,
> extends GameRules<State, Args, CommandIn, Command, Event> {
  views: Views;
}

/**
 * Parts known before `views`. Kept free of `Views` so that passing it
 * around cannot add a `ViewMap` candidate to `Views` inference.
 */
export interface GameRules<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
> {
  before?: (
    ctx: CommandContext<State, Event>,
    command: Command,
  ) => void;
  commands: z.ZodType<Command, CommandIn>;
  events: z.ZodType<Event>;
  handlers: CommandHandlers<State, Command, Event>;
  initial: (...args: Args) => State;
  /** Recovers the args of `initial` from a logged game. */
  recover?: (events: readonly Event[]) => Args;
  reducers: EventReducers<State, Event>;
  setup?: (
    ctx: EmitContext<State, Event>,
    ...args: Args
  ) => void;
}

/** Working copy of state while one command (or setup) runs. */
class Work<State, Event extends Tagged> {
  readonly context: EmitContext<State, Event>;
  readonly events: Event[] = [];

  constructor(
    public state: State,
    private readonly reducers: EventReducers<State, Event>,
    random: RandomSource,
  ) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const work = this;
    this.context = {
      emit: (event) => {
        work.events.push(event);
        work.state = reduce(work.reducers, work.state, event);
      },
      random,
      get state() {
        return work.state;
      },
    };
  }
}

function reduce<State, Event extends Tagged>(
  reducers: EventReducers<State, Event>,
  state: State,
  event: Event,
): State {
  // Keyed by `type`, so the reducer matches the event.
  const reducer = reducers[event.type as Event['type']] as (
    s: State,
    e: Event,
  ) => State;
  return reducer(state, event);
}

/**
 * A built game: pure rules plus the means to start or resume
 * instances of it. Holds no game state itself.
 */
export class GameDefinition<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
  Views extends ViewMap<State, Event>,
> {
  constructor(
    readonly parts: GameParts<
      State,
      Args,
      CommandIn,
      Command,
      Event,
      Views
    >,
  ) {}

  /** Starts a new game; `args` are the parameters of `initial`. */
  create(
    args: Args,
    options: CreateOptions,
  ): GameInstance<State, CommandIn, Command, Event, Views> {
    const { initial, setup } = this.parts;
    const game = this.instance(initial(...args), [], options);
    if (setup) {
      const work = new Work(
        game.state,
        this.parts.reducers,
        options.random,
      );
      setup(work.context, ...args);
      game.append(work.events, work.state);
    }
    return game;
  }

  /**
   * Rebuilds a game from its log. Nothing is re-rolled. The args of
   * `initial` come from `recover`, or are empty without one.
   */
  restore(
    events: readonly Event[],
    options: CreateOptions,
  ): GameInstance<State, CommandIn, Command, Event, Views> {
    const { initial, recover, reducers } = this.parts;
    const args = recover
      ? recover(events)
      : ([] as unknown as Args);
    const state = events.reduce(
      (current, event) => reduce(reducers, current, event),
      initial(...args),
    );
    return this.instance(state, events, options);
  }

  /** Resumes from a known state with an empty log, e.g. a fixture. */
  resume(
    state: State,
    options: CreateOptions,
  ): GameInstance<State, CommandIn, Command, Event, Views> {
    return this.instance(state, [], options);
  }

  private instance(
    state: State,
    events: readonly Event[],
    options: CreateOptions,
  ) {
    return new GameInstance(
      this.parts,
      state,
      events,
      options.random,
    );
  }
}

/** One running game: its current state, its log and its views. */
export class GameInstance<
  State,
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
  Views extends ViewMap<State, Event>,
> {
  get events(): readonly Event[] {
    return this.log;
  }

  get state(): State {
    return this.current;
  }

  private current: State;
  private readonly listeners = new Set<
    (events: readonly Event[]) => void
  >();
  private readonly log: Event[];

  constructor(
    private readonly parts: Pick<
      GameParts<State, never, CommandIn, Command, Event, Views>,
      'before' | 'commands' | 'handlers' | 'reducers' | 'views'
    >,
    state: State,
    events: readonly Event[],
    private readonly random: RandomSource,
  ) {
    this.current = state;
    this.log = [...events];
  }

  /** @internal Commits events produced outside `dispatch` (setup). */
  append(events: readonly Event[], state: State): void {
    this.log.push(...events);
    this.current = state;
  }

  /**
   * Validates `command`, runs its handler and commits the events it
   * emitted. Refusals leave the game untouched.
   */
  dispatch(
    playerId: string,
    command: CommandIn,
  ): Decision<Event> {
    const parsed = this.parts.commands.safeParse(command);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0].message,
        ok: false,
      };
    }
    const work = new Work(
      this.current,
      this.parts.reducers,
      this.random,
    );
    const ctx: CommandContext<State, Event> = {
      playerId,
      emit: work.context.emit,
      random: this.random,
      get state() {
        return work.state;
      },
    };
    try {
      this.parts.before?.(ctx, parsed.data);
      // The handler map is keyed by `type`, so the entry matches the command.
      const handler = this.parts.handlers[
        parsed.data.type as Command['type']
      ] as (c: typeof ctx, command: Command) => void;
      handler(ctx, parsed.data);
    } catch (error) {
      if (error instanceof RuleError) {
        return { error: error.message, ok: false };
      }
      throw error;
    }
    this.append(work.events, work.state);
    for (const listener of this.listeners) {
      listener(work.events);
    }
    return { events: work.events, ok: true };
  }

  /** Calls `listener` with the events of every successful dispatch. */
  subscribe(
    listener: (events: readonly Event[]) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Runs the named view; its args are those the view declares. */
  view<K extends keyof Views & string>(
    name: K,
    ...args: ViewArgs<Views[K]>
  ): ReturnType<Views[K]> {
    const snapshot: Snapshot<State, Event> = {
      events: this.log,
      state: this.current,
    };
    return this.parts.views[name](
      snapshot,
      ...args,
    ) as ReturnType<Views[K]>;
  }
}

/** First step: how the game starts and what it speaks. */
export function defineGame<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
>(spec: {
  commands: z.ZodType<Command, CommandIn>;
  events: z.ZodType<Event>;
  initial: (...args: Args) => State;
}) {
  return {
    /** Next: one reducer per event type. */
    reduce(reducers: EventReducers<State, Event>) {
      return {
        /** Next: one handler per command type. */
        on(
          handlers: CommandHandlers<State, Command, Event>,
          options: {
            /** Runs before every handler, e.g. a turn check. */
            before?: (
              ctx: CommandContext<State, Event>,
              command: Command,
            ) => void;
          } = {},
        ) {
          const base = {
            ...spec,
            ...options,
            handlers,
            reducers,
          };
          return {
            build: () => finish(base, {}),
            /** Next: opening events, given the args of `initial`. */
            setup(
              setup: (
                ctx: EmitContext<State, Event>,
                ...args: Args
              ) => void,
            ) {
              return afterSetup({ ...base, setup });
            },
            views: <const Views extends ViewMap<State, Event>>(
              views: Views,
            ) => finish(base, views),
          };
        },
      };
    },
  };
}

function afterSetup<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
>(base: GameRules<State, Args, CommandIn, Command, Event>) {
  return {
    build: () => finish(base, {}),
    /** Optional: how `restore` finds the args of `initial` in a log. */
    recover(recover: (events: readonly Event[]) => Args) {
      const next = { ...base, recover };
      return {
        build: () => finish(next, {}),
        views: <const Views extends ViewMap<State, Event>>(
          views: Views,
        ) => finish(next, views),
      };
    },
    /** Last: named, typed read models. Redaction belongs here. */
    views: <const Views extends ViewMap<State, Event>>(
      views: Views,
    ) => finish(base, views),
  };
}

function finish<
  State,
  Args extends unknown[],
  CommandIn,
  Command extends Tagged,
  Event extends Tagged,
  Views extends ViewMap<State, Event>,
>(
  base: GameRules<State, Args, CommandIn, Command, Event>,
  views: Views,
) {
  return {
    /** Freezes the definition. */
    build: () =>
      new GameDefinition<
        State,
        Args,
        CommandIn,
        Command,
        Event,
        Views
      >({
        ...base,
        views,
      }),
  };
}
