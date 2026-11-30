/** A command the current state does not allow. Becomes `{ok:false}`. */
export class RuleError extends Error {}

/**
 * Wraps a mutating function as a pure reducer: it edits a deep copy
 * so the previous state is never touched.
 */
export function draft<State, Event>(
  fn: (draft: State, event: Event) => void,
): (state: State, event: Event) => State {
  return (state, event) => {
    try {
      const copy = structuredClone(state);
      fn(copy, event);
      return copy;
    } catch (error) {
      console.error(error);
      return state;
    }
  };
}

/** Asserts `condition`, otherwise refuses with `message`. */
export function ensure(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    fail(message);
  }
}

/** Refuses the command with `message`; nothing is appended. */
export function fail(message: string): never {
  throw new RuleError(message);
}

/**
 * Narrows a `{kind}` phase to the given kinds, or refuses. Lets a
 * handler read phase-specific fields without casts.
 */
export function inPhase<
  Phase extends { readonly kind: string },
  const Kind extends Phase['kind'],
>(
  phase: Phase,
  kinds: Kind | readonly Kind[],
  message = 'Unexpected command',
): Extract<Phase, { kind: Kind }> {
  const allowed: readonly string[] = Array.isArray(kinds)
    ? kinds
    : [kinds];
  if (!allowed.includes(phase.kind)) {
    fail(message);
  }
  return phase as Extract<Phase, { kind: Kind }>;
}
