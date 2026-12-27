// Spec: prototype/deliverable4/interaction5/randomness
import { hasDuplicate } from "../item/item-collection.js";
import { VALID, invalid } from "../shared/verdict.js";

/** @typedef {import("../item/item-collection.js").Item} Item */

/**
 * The random state: what the next random choice comes from. A whole number
 * from 1 to 2147483646, or one of the two fixed ones for tests. It is plain
 * data, so a match that keeps it can be copied, and later written down (D111).
 *
 * @typedef {number | typeof AlwaysLowest | typeof AlwaysHighest} RandomState
 */

/**
 * What a random choice chose, and the next random state, for whoever makes the
 * next choice. The old random state would give the same number again.
 *
 * @template T
 * @typedef {{ chosen: T, randomState: RandomState }} RandomChoice
 */

/** For tests: always the lowest number, and the next random state is this one (D116). */
export const AlwaysLowest = "AlwaysLowest";
/** For tests: always the highest number, and the next random state is this one (D116). */
export const AlwaysHighest = "AlwaysHighest";

// The "minimal standard" generator, a rule of the Engine and not of each
// language, so the same seed gives the same game everywhere (D113). The largest
// product, about 1.04e14, is below 2^53, so a JavaScript number stays exact.
const RandomMultiplier = 48271;
const RandomModulus = 2147483647;

/**
 * Says whether the client gave a seed: the first random state of a game (D115).
 * The fixed random states are seeds too, so a test can start a game with one.
 *
 * @example
 * validateSeed(0).reason; // "the seed must be a whole number from 1 to 2147483646"
 *
 * @param {unknown} seed
 * @returns {import("../shared/verdict.js").Check}
 */
export function validateSeed(seed) {
  if (seed === AlwaysLowest || seed === AlwaysHighest) {
    return VALID;
  }
  if (!Number.isInteger(seed) || seed < 1 || seed >= RandomModulus) {
    return invalid("the seed must be a whole number from 1 to 2147483646");
  }
  return VALID;
}

/**
 * The only function that makes a random number: a whole number from low to
 * high, both included, and the next random state. It remembers nothing, so the
 * same random state always gives the same number.
 *
 * @example
 * nextRandomInteger(1, 10, 1); // { chosen: 2, randomState: 48271 }
 *
 * @param {number} low
 * @param {number} high At least low.
 * @param {RandomState} randomState
 * @returns {RandomChoice<number>}
 * @throws {Error} When low is higher than high.
 */
export function nextRandomInteger(low, high, randomState) {
  if (low > high) {
    throw new Error(
      `precondition failed: low <= high: expected a range, got ${low} to ${high}`,
    );
  }
  if (randomState === AlwaysLowest) {
    return { chosen: low, randomState };
  }
  if (randomState === AlwaysHighest) {
    return { chosen: high, randomState };
  }
  const next = (randomState * RandomMultiplier) % RandomModulus;
  return { chosen: low + (next % (high - low + 1)), randomState: next };
}

/**
 * Picks distinct items with equal chance, so a match can draw its Final Answer Set
 * from the Global Item Set, or from what is left of it while the items are distributed. The set is not
 * modified and the order is random.
 *
 * @example
 * pickRandomItems([1, 3, 9], 2, AlwaysLowest).chosen; // [1, 3]
 *
 * @param {Item[]} itemSet At least 2 items, no duplicates.
 * @param {number} count From 1 to one less than the size of the set.
 * @param {RandomState} randomState
 * @returns {RandomChoice<Item[]> | import("../shared/verdict.js").Invalid}
 * @throws {Error} With fewer than 2 items or a duplicate.
 */
export function pickRandomItems(itemSet, count, randomState) {
  assertItemSet(itemSet);

  if (count < 1) {
    return invalid("count must be at least 1");
  }
  if (count >= itemSet.length) {
    return invalid("count must be smaller than the size of the set");
  }
  return drawOneByOne(itemSet, count, randomState);
}

/**
 * The whole list in random order, every order with the same chance. Used for
 * the positions of the players. The list passed in is not changed.
 *
 * @example
 * randomOrderOf([1, 2, 3], AlwaysHighest).chosen; // [3, 1, 2]
 *
 * @template T
 * @param {T[]} list
 * @param {RandomState} randomState
 * @returns {RandomChoice<T[]>}
 */
export function randomOrderOf(list, randomState) {
  return drawOneByOne(list, list.length, randomState);
}

/**
 * One entry of any list, such as moves or main actions. Every entry has the
 * same chance. Every random choice of the Engine is made in this file (D101).
 *
 * @example
 * pickOneOf(["a", "b", "c"], AlwaysLowest).chosen; // "a"
 *
 * @template T
 * @param {T[]} list
 * @param {RandomState} randomState
 * @returns {RandomChoice<T>}
 * @throws {Error} For an empty list: there is nothing to pick.
 */
export function pickOneOf(list, randomState) {
  if (list.length === 0) {
    throw new Error(
      "precondition failed: list is not empty: expected at least one entry, got []",
    );
  }
  const place = nextRandomInteger(0, list.length - 1, randomState);
  return { chosen: list[place.chosen], randomState: place.randomState };
}

/**
 * Says whether something that happens 1 time in `count`, on average, happens
 * now.
 *
 * @example
 * isOneTimeIn(5, AlwaysLowest).chosen; // true
 *
 * @param {number} count At least 1.
 * @param {RandomState} randomState
 * @returns {RandomChoice<boolean>}
 * @throws {Error} With a count below 1.
 */
export function isOneTimeIn(count, randomState) {
  if (count < 1) {
    throw new Error(
      `precondition failed: count >= 1: expected a count of 1 or more, got ${count}`,
    );
  }
  const number = nextRandomInteger(1, count, randomState);
  return { chosen: number.chosen === 1, randomState: number.randomState };
}

/**
 * Its own minimum, one item to pick and one to leave: while the sets are distributed, fewer
 * items than a Global Item Set holds can be left.
 *
 * @param {Item[]} itemSet
 * @throws {Error} With fewer than 2 items or a duplicate.
 */
function assertItemSet(itemSet) {
  const received = JSON.stringify(itemSet);
  if (itemSet.length < 2) {
    throw new Error(
      `the item set must have at least 2 items: expected 2 or more, got ${received}`,
    );
  }
  if (hasDuplicate(itemSet)) {
    throw new Error(
      `the item set must not contain duplicates: expected distinct items, got ${received}`,
    );
  }
}

/**
 * Count different entries of the list, in the order in which they are drawn:
 * a Fisher-Yates shuffle that stops after count entries. One random number for
 * each entry drawn.
 *
 * @template T
 * @param {T[]} list Not changed: the shuffle works on a copy.
 * @param {number} count From 0 to the size of the list.
 * @param {RandomState} randomState
 * @returns {RandomChoice<T[]>}
 */
function drawOneByOne(list, count, randomState) {
  const pool = [...list];
  let current = randomState;
  for (let index = 0; index < count; index += 1) {
    const place = nextRandomInteger(index, pool.length - 1, current);
    [pool[index], pool[place.chosen]] = [pool[place.chosen], pool[index]];
    current = place.randomState;
  }
  return { chosen: pool.slice(0, count), randomState: current };
}
