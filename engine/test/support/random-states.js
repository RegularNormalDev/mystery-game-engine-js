// Random states for the tests: the two fixed ones, and "many calls" in a row.
import {
  AlwaysHighest,
  AlwaysLowest,
} from "../../src/randomness/randomness.js";

export { AlwaysHighest, AlwaysLowest };

/**
 * Makes the same choice `times` times. The first call uses the seed, and each
 * next one the random state that the one before returned.
 *
 * @template T
 * @param {number} times
 * @param {(randomState: number | string) => { chosen: T, randomState: number | string }} choose
 * @param {number | string} [seed] The seed 1 unless a case names another.
 * @returns {{ chosen: T[], randomState: number | string }} Every choice, and the last random state.
 */
export function manyCalls(times, choose, seed = 1) {
  const chosen = [];
  let randomState = seed;
  for (let call = 0; call < times; call += 1) {
    const choice = choose(randomState);
    chosen.push(choice.chosen);
    randomState = choice.randomState;
  }
  return { chosen, randomState };
}

/**
 * How many times each value was chosen.
 *
 * @param {unknown[]} chosen
 * @returns {Map<unknown, number>}
 */
export function countsOf(chosen) {
  const counts = new Map();
  for (const value of chosen) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
