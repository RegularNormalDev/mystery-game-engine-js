// The engine takes one seed when a game starts, and every random choice of the
// game follows from it. This file picks one when the person gave none.
import { randomInt } from "node:crypto";

/** The largest seed the engine accepts (prototype D115). */
export const LARGEST_SEED = 2147483646;

/**
 * The seed of a round: the one typed with --seed, so the round repeats, or a
 * random one. The engine checks it, and refuses one that is not a seed.
 *
 * @example
 * seedOf(7); // 7
 * seedOf(undefined); // a random whole number from 1 to 2147483646
 *
 * @param {number | undefined} given
 * @returns {number}
 */
export function seedOf(given) {
  return given ?? randomSeed();
}

/**
 * A seed nobody can guess (D114): from the operating system's secure random
 * numbers, not Math.random.
 *
 * @example
 * randomSeed(999999); // a whole number from 1 to 999999
 *
 * @param {number} [largest] At most LARGEST_SEED. The menu asks for a short one,
 *   so its Repeat line stays easy to type.
 * @returns {number}
 */
export function randomSeed(largest = LARGEST_SEED) {
  return randomInt(1, largest + 1);
}
