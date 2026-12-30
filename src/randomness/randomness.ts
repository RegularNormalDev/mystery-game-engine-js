// Spec: prototype/deliverable5/interaction4/randomness
import { hasDuplicate } from "../item/item-collection.ts";
import { entryAt } from "../shared/entry-at.ts";
import { VALID, invalid } from "../shared/verdict.ts";
import { bytesOf, sha256 } from "./sha256.ts";
import type { Item } from "../item/item-collection.ts";
import type { Check, Invalid } from "../shared/verdict.ts";

/** The seed of the game, and how many hashes are already used, from 0. */
type SeedAndCounter = { readonly seed: string; readonly counter: number };

/**
 * The random state: what the next random choice comes from. The seed of the
 * game and a counter, or one of the two fixed ones for tests. It is plain data,
 * so a match that keeps it can be copied, and later written down (D111). The
 * seed is in it, so it is as secret as the seed (D126).
 */
export type RandomState =
  SeedAndCounter | typeof AlwaysLowest | typeof AlwaysHighest;

/**
 * What a random choice chose, and the next random state, for whoever makes the
 * next choice. The old random state would give the same number again.
 */
export type RandomChoice<T> = {
  readonly chosen: T;
  readonly randomState: RandomState;
};

/** For tests: always the lowest number, and the next random state is this one (D116). */
export const AlwaysLowest = "AlwaysLowest" as const;
/** For tests: always the highest number, and the next random state is this one (D116). */
export const AlwaysHighest = "AlwaysHighest" as const;

/** 2^32: how many values the first 4 bytes of a hash can have. */
const RandomValueCount = 4294967296;
const SeedBytes = 32;
const CounterBytes = 8;
/** 2^53 - 1: the largest whole number that is exact in every language. */
const MaxCounter = 9007199254740991;

/**
 * Says whether the client gave a seed: 256 bits, written in hexadecimal, so
 * there is only one way to write each one (D124). It cannot say whether the
 * seed is easy to guess: taking it from a secure random source is up to the
 * client (D125). The fixed random states are seeds too, so a test can start a
 * game with one.
 *
 * @example
 * validateSeed(5).reason; // "the seed must be a text of 64 characters, each one from 0 to 9 or from a to f"
 */
export function validateSeed(seed: unknown): Check {
  if (seed === AlwaysLowest || seed === AlwaysHighest) {
    return VALID;
  }
  if (isSeedText(seed)) {
    return VALID;
  }
  return invalid(
    "the seed must be a text of 64 characters, each one from 0 to 9 or from a to f",
  );
}

function isSeedText(seed: unknown): seed is string {
  return typeof seed === "string" && /^[0-9a-f]{64}$/.test(seed);
}

/**
 * Checks a random state that comes from outside, in a saved game (D138). A
 * game that starts has its first one from firstRandomState, which needs no
 * check.
 *
 * @example
 * validateRandomState({ seed, counter: -1 }).reason; // "the counter must be a whole number from 0 to 9007199254740991"
 */
export function validateRandomState(randomState: unknown): Check {
  if (randomState === AlwaysLowest || randomState === AlwaysHighest) {
    return VALID;
  }
  if (!hasSeedAndCounter(randomState) || !isSeedText(randomState.seed)) {
    return invalid("the random state must have a seed and a counter");
  }
  return isCounter(randomState.counter)
    ? VALID
    : invalid(`the counter must be a whole number from 0 to ${MaxCounter}`);
}

function isCounter(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return false;
  }
  return value >= 0 && value <= MaxCounter;
}

/**
 * The seed of the game that this random state belongs to.
 *
 * @example
 * seedOf({ seed, counter: 258 }) === seed; // true
 */
export function seedOf(randomState: RandomState): string {
  return typeof randomState === "string" ? randomState : randomState.seed;
}

/** A record with exactly these two fields, whatever is in them. */
function hasSeedAndCounter(
  value: unknown,
): value is { readonly seed: unknown; readonly counter: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "seed" in value &&
    "counter" in value &&
    Object.keys(value).length === 2
  );
}

/**
 * The random state that a game starts with.
 *
 * @example
 * firstRandomState(seed); // { seed, counter: 0 }
 *
 * @param seed One that validateSeed accepts.
 */
export function firstRandomState(seed: string): RandomState {
  if (seed === AlwaysLowest || seed === AlwaysHighest) {
    return seed;
  }
  return { seed, counter: 0 };
}

/**
 * The only function that makes a random number: a whole number from low to
 * high, both included, and the next random state. It is a secure generator
 * (D121) and a rule of the Engine, not of each language, so the same seed gives
 * the same game everywhere (D113). It remembers nothing, so the same random
 * state always gives the same number.
 *
 * @example
 * nextRandomInteger(1, 10, firstRandomState(seed)).randomState; // { seed, counter: 1 }
 *
 * @param high At least low.
 * @throws {Error} When low is higher than high, or the range is larger than
 *   the values that a hash can give.
 */
export function nextRandomInteger(
  low: number,
  high: number,
  randomState: RandomState,
): RandomChoice<number> {
  assertRange(low, high);
  if (randomState === AlwaysLowest) {
    return { chosen: low, randomState };
  }
  if (randomState === AlwaysHighest) {
    return { chosen: high, randomState };
  }
  const rangeSize = high - low + 1;
  const value = randomValueOf(randomState);
  const next = { ...randomState, counter: randomState.counter + 1 };
  // The last values would give some numbers a higher chance, so they are
  // refused, and the next hash is used (D123).
  if (value >= RandomValueCount - (RandomValueCount % rangeSize)) {
    return nextRandomInteger(low, high, next);
  }
  return { chosen: low + (value % rangeSize), randomState: next };
}

function assertRange(low: number, high: number): void {
  if (low > high) {
    throw new Error(
      `precondition failed: low <= high: expected a range, got ${low} to ${high}`,
    );
  }
  if (high - low + 1 > RandomValueCount) {
    throw new Error(
      `precondition failed: rangeSize <= RandomValueCount: expected at most ${RandomValueCount} numbers, got ${low} to ${high}`,
    );
  }
}

/**
 * The value of this random state: the first 4 bytes of its hash, with the
 * largest part first.
 *
 * @example
 * randomValueOf({ seed, counter: 0 }); // a whole number from 0 to 4294967295
 */
export function randomValueOf(randomState: SeedAndCounter): number {
  return sha256(bytesToHash(randomState))
    .slice(0, 4)
    .reduce((value, byte) => value * 256 + byte, 0);
}

/**
 * What goes into SHA-256. One different byte gives another game, so this is
 * part of the specification (D122).
 *
 * @example
 * bytesToHash({ seed, counter: 258 }).slice(-2); // [1, 2]
 *
 * @returns 40 bytes: the 32 of the seed, as they are written, and the 8 of
 *   the counter, with the largest part first.
 */
export function bytesToHash({
  seed,
  counter,
}: SeedAndCounter): readonly number[] {
  const seedBytes = Array.from({ length: SeedBytes }, (_, index) =>
    Number.parseInt(seed.slice(2 * index, 2 * index + 2), 16),
  );
  return [...seedBytes, ...bytesOf(counter, CounterBytes)];
}

/**
 * Picks distinct items with equal chance, so a match can draw its Final Answer Set
 * from the Global Item Set, or from what is left of it while the items are distributed. The set is not
 * modified and the order is random.
 *
 * @example
 * pickRandomItems([1, 3, 9], 2, AlwaysLowest).chosen; // [1, 3]
 *
 * @param itemSet At least 2 items, no duplicates.
 * @param count From 1 to one less than the size of the set.
 * @throws {Error} With fewer than 2 items or a duplicate.
 */
export function pickRandomItems(
  itemSet: readonly Item[],
  count: number,
  randomState: RandomState,
): RandomChoice<readonly Item[]> | Invalid {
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
 */
export function randomOrderOf<T>(
  list: readonly T[],
  randomState: RandomState,
): RandomChoice<readonly T[]> {
  return drawOneByOne(list, list.length, randomState);
}

/**
 * One entry of any list, such as moves or main actions. Every entry has the
 * same chance. Every random choice of the Engine is made in this file (D101).
 *
 * @example
 * pickOneOf(["a", "b", "c"], AlwaysLowest).chosen; // "a"
 *
 * @throws {Error} For an empty list: there is nothing to pick.
 */
export function pickOneOf<T>(
  list: readonly T[],
  randomState: RandomState,
): RandomChoice<T> {
  if (list.length === 0) {
    throw new Error(
      "precondition failed: list is not empty: expected at least one entry, got []",
    );
  }
  const place = nextRandomInteger(0, list.length - 1, randomState);
  return {
    chosen: entryAt(list, place.chosen),
    randomState: place.randomState,
  };
}

/**
 * Says whether something that happens 1 time in `count`, on average, happens
 * now.
 *
 * @example
 * isOneTimeIn(5, AlwaysLowest).chosen; // true
 *
 * @param count At least 1.
 * @throws {Error} With a count below 1.
 */
export function isOneTimeIn(
  count: number,
  randomState: RandomState,
): RandomChoice<boolean> {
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
 * @throws {Error} With fewer than 2 items or a duplicate.
 */
function assertItemSet(itemSet: readonly Item[]): void {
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
 * @param list Not changed: the shuffle works on a copy.
 * @param count From 0 to the size of the list.
 */
function drawOneByOne<T>(
  list: readonly T[],
  count: number,
  randomState: RandomState,
): RandomChoice<readonly T[]> {
  const pool = [...list];
  let current = randomState;
  for (let index = 0; index < count; index += 1) {
    const place = nextRandomInteger(index, pool.length - 1, current);
    const drawn = entryAt(pool, place.chosen);
    pool[place.chosen] = entryAt(pool, index);
    pool[index] = drawn;
    current = place.randomState;
  }
  return { chosen: pool.slice(0, count), randomState: current };
}
