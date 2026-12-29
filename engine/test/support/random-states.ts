// Random states for the tests: the two fixed ones, and "many calls" in a row.
import {
  AlwaysHighest,
  AlwaysLowest,
} from "../../src/randomness/randomness.ts";

import type {
  RandomChoice,
  RandomState,
} from "../../src/randomness/randomness.ts";

export { AlwaysHighest, AlwaysLowest };

/**
 * Makes the same choice `times` times. The first call uses the seed, and each
 * next one the random state that the one before returned.
 *
 * @param seed The seed 1 unless a case names another.
 * @returns Every choice, and the last random state.
 */
export function manyCalls<T>(
  times: number,
  choose: (randomState: RandomState) => RandomChoice<T>,
  seed: RandomState = 1,
): RandomChoice<readonly T[]> {
  const chosen: T[] = [];
  let randomState = seed;
  for (let call = 0; call < times; call += 1) {
    const choice = choose(randomState);
    chosen.push(choice.chosen);
    randomState = choice.randomState;
  }
  return { chosen, randomState };
}

/** How many times each value was chosen. */
export function countsOf<T>(chosen: readonly T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of chosen) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
