// Random states for the tests: the two fixed ones, and "many calls" in a row.
import {
  AlwaysHighest,
  AlwaysLowest,
  firstRandomState,
} from "../../src/randomness/randomness.ts";

import type {
  RandomChoice,
  RandomState,
} from "../../src/randomness/randomness.ts";

export { AlwaysHighest, AlwaysLowest };

/**
 * The seed a case writes as a short number (D128): the text of 64 characters
 * that ends in it, with only zeros before it. Only for tests.
 */
export const shortSeed = (number: number): string =>
  String(number).padStart(64, "0");

/** The first random state of that seed. */
export const stateOfSeed = (number: number): RandomState =>
  firstRandomState(shortSeed(number));

/**
 * Makes the same choice `times` times. The first call uses the first random
 * state of the seed, and each next one the one that the call before returned.
 *
 * @param first Of the seed 1 unless a case names another.
 * @returns Every choice, and the last random state.
 */
export function manyCalls<T>(
  times: number,
  choose: (randomState: RandomState) => RandomChoice<T>,
  first: RandomState = stateOfSeed(1),
): RandomChoice<readonly T[]> {
  const chosen: T[] = [];
  let randomState = first;
  for (let call = 0; call < times; call += 1) {
    const choice = choose(randomState);
    chosen.push(choice.chosen);
    randomState = choice.randomState;
  }
  return { chosen, randomState };
}

/** Bytes in hexadecimal, as the check vectors write a hash. */
export const hexOf = (bytes: readonly number[]): string =>
  bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** How many times each value was chosen. */
export function countsOf<T>(chosen: readonly T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of chosen) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
