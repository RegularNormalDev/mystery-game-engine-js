// Spec: prototype/deliverable4/interaction4/randomness
import { hasDuplicate } from "../item/item-collection.js";
import { invalid } from "../shared/verdict.js";

/** @typedef {import("../item/item-collection.js").Item} Item */
/** @typedef {(low: number, high: number) => number} RandomInteger Inclusive. */

/**
 * Picks distinct items with equal chance, so a match can draw its Final Answer Set
 * from the Global Item Set, or from what is left of it while the items are distributed. The set is not
 * modified and the order is random.
 *
 * @example
 * pickRandomItems([1, 3, 9], 2, (low) => low); // [1, 3]
 *
 * @param {Item[]} itemSet At least 2 items, no duplicates.
 * @param {number} count From 1 to one less than the size of the set.
 * @param {RandomInteger} randomInteger
 * @returns {Item[] | import("../shared/verdict.js").Invalid}
 * @throws {Error} With fewer than 2 items or a duplicate.
 */
export function pickRandomItems(itemSet, count, randomInteger) {
  assertItemSet(itemSet);

  if (count < 1) {
    return invalid("count must be at least 1");
  }
  if (count >= itemSet.length) {
    return invalid("count must be smaller than the size of the set");
  }
  return drawOneByOne(itemSet, count, randomInteger);
}

/**
 * The whole list in random order, every order with the same chance. Used for
 * the positions of the players. The list passed in is not changed.
 *
 * @example
 * randomOrderOf([1, 2, 3], (low, high) => high); // [3, 1, 2]
 *
 * @template T
 * @param {T[]} list
 * @param {RandomInteger} randomInteger
 * @returns {T[]}
 */
export function randomOrderOf(list, randomInteger) {
  return drawOneByOne(list, list.length, randomInteger);
}

/**
 * One entry of any list, such as moves or main actions. Every entry has the
 * same chance. Every random choice of the Engine is made in this file (D101).
 *
 * @example
 * pickOneOf(["a", "b", "c"], (low) => low); // "a"
 *
 * @template T
 * @param {T[]} list
 * @param {RandomInteger} randomInteger
 * @returns {T}
 * @throws {Error} For an empty list: there is nothing to pick.
 */
export function pickOneOf(list, randomInteger) {
  if (list.length === 0) {
    throw new Error(
      "precondition failed: list is not empty: expected at least one entry, got []",
    );
  }
  return list[randomInteger(0, list.length - 1)];
}

/**
 * Says whether something that happens 1 time in `count`, on average, happens
 * now.
 *
 * @example
 * isOneTimeIn(5, (low) => low); // true
 *
 * @param {number} count At least 1.
 * @param {RandomInteger} randomInteger
 * @returns {boolean}
 * @throws {Error} With a count below 1.
 */
export function isOneTimeIn(count, randomInteger) {
  if (count < 1) {
    throw new Error(
      `precondition failed: count >= 1: expected a count of 1 or more, got ${count}`,
    );
  }
  return randomInteger(1, count) === 1;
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
 * a Fisher-Yates shuffle that stops after count entries.
 *
 * @template T
 * @param {T[]} list Not changed: the shuffle works on a copy.
 * @param {number} count From 0 to the size of the list.
 * @param {RandomInteger} randomInteger
 * @returns {T[]}
 */
function drawOneByOne(list, count, randomInteger) {
  const pool = [...list];
  for (let index = 0; index < count; index += 1) {
    const chosen = randomInteger(index, pool.length - 1);
    [pool[index], pool[chosen]] = [pool[chosen], pool[index]];
  }
  return pool.slice(0, count);
}
