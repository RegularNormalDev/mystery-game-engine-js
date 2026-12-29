// Spec: prototype/deliverable4/interaction5/item/item-collection
// The sets of items of a game. It receives items; drawing them is randomness.
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import type { Check, Invalid } from "../shared/verdict.ts";

export type Item = number;

export type ItemSubset = {
  /** A SubsetKind, or any later one. */
  readonly kind: string;
  readonly items: readonly Item[];
  /** Only a Player Set has one. */
  readonly ownerPosition: number | null;
};

export type Partition = {
  readonly globalItemSet: readonly Item[];
  readonly subsets: readonly ItemSubset[];
  /** The global items in no subset. */
  readonly remainingItemSet: readonly Item[];
};

export const SubsetKind = Object.freeze({
  FinalAnswerSet: "FinalAnswerSet",
  PlayerSet: "PlayerSet",
  RemainingItemSet: "RemainingItemSet",
} as const);

/**
 * Tells whether a list of items breaks the "each item once" rule of a set.
 *
 * @example
 * hasDuplicate([1, 1, 3]); // true
 */
export function hasDuplicate(items: readonly unknown[]): boolean {
  return new Set(items).size !== items.length;
}

/**
 * A move that has to be a list of items, as the client sent it. Whether each
 * one is an item of the game is checked by the action, with its own reason.
 *
 * @example
 * itemsFrom([1, 3]); // [1, 3]
 *
 * @throws {TypeError} When it is not a list: the client has a mistake.
 */
export function itemsFrom(move: unknown): readonly Item[] {
  if (!Array.isArray(move)) {
    throw new TypeError(
      `the move is not a list: expected a list of items, got ${JSON.stringify(move)}`,
    );
  }
  return move;
}

/**
 * One item for the Final Answer Set and one for each of 2 players, at least.
 *
 * @throws {Error} With fewer than 3 items or a duplicate.
 */
function assertGlobalItemSet(globalItemSet: readonly Item[]): void {
  if (globalItemSet.length < 3) {
    rejectGlobalItemSet("must have at least 3 items", globalItemSet);
  }
  if (hasDuplicate(globalItemSet)) {
    rejectGlobalItemSet("must not contain duplicates", globalItemSet);
  }
}

/**
 * Makes one subset of the Global Item Set.
 *
 * @example
 * createSubset([1, 2, 3], SubsetKind.PlayerSet, [2], 1).items; // [2]
 *
 * @throws {Error} When the Global Item Set breaks its precondition.
 */
export function createSubset(
  globalItemSet: readonly Item[],
  kind: string,
  items: readonly Item[],
  ownerPosition: number | null = null,
): ItemSubset | Invalid {
  assertGlobalItemSet(globalItemSet);

  if (kind === SubsetKind.RemainingItemSet) {
    return invalid("the remaining item set is computed, not created");
  }
  const itemCheck = validateItems(globalItemSet, items);
  if (isInvalid(itemCheck)) {
    return itemCheck;
  }
  const ownerCheck = validateOwner(kind, ownerPosition);
  if (isInvalid(ownerCheck)) {
    return ownerCheck;
  }
  return { kind, items: [...items], ownerPosition };
}

/**
 * Splits the Global Item Set into subsets that share no item, plus what remains.
 *
 * @example
 * const set = createSubset([1, 2, 3], SubsetKind.FinalAnswerSet, [2]);
 * partitionItemSet([1, 2, 3], [set]).remainingItemSet; // [1, 3]
 *
 * @param subsets At least one.
 * @throws {Error} When the Global Item Set breaks its precondition.
 */
export function partitionItemSet(
  globalItemSet: readonly Item[],
  subsets: readonly ItemSubset[],
): Partition | Invalid {
  assertGlobalItemSet(globalItemSet);

  if (subsets.length === 0) {
    return invalid("a partition needs at least one subset");
  }
  const accepted = acceptSubsets(globalItemSet, subsets);
  if (isInvalid(accepted)) {
    return accepted;
  }
  return {
    globalItemSet: [...globalItemSet],
    subsets: accepted,
    remainingItemSet: computeRemainingItemSet(globalItemSet, accepted),
  };
}

/**
 * @example
 * findSubset(partition, SubsetKind.PlayerSet, 2);
 */
export function findSubset(
  partition: Partition,
  kind: string,
  ownerPosition: number | null = null,
): ItemSubset | null {
  const found = partition.subsets.find(
    (subset) => subset.kind === kind && subset.ownerPosition === ownerPosition,
  );
  return found ?? null;
}

/**
 * The set that is guessed. Every partition of a game has it.
 *
 * @example
 * finalAnswerSetOf(partition).items.length; // how many items a guess has
 *
 * @throws {Error} When the partition has no Final Answer Set.
 */
export function finalAnswerSetOf(partition: Partition): ItemSubset {
  const finalAnswerSet = findSubset(partition, SubsetKind.FinalAnswerSet);
  if (finalAnswerSet === null) {
    const received = JSON.stringify(partition.subsets);
    throw new Error(
      `the partition has no Final Answer Set: expected a FinalAnswerSet subset, got ${received}`,
    );
  }
  return finalAnswerSet;
}

/**
 * The subsets, each one right on its own and all of them together.
 */
function acceptSubsets(
  globalItemSet: readonly Item[],
  subsets: readonly ItemSubset[],
): readonly ItemSubset[] | Invalid {
  const checked = recreateSubsets(globalItemSet, subsets);
  const refused = checked.find(isInvalid);
  if (refused !== undefined) {
    return refused;
  }
  const accepted = checked.filter(
    (each): each is ItemSubset => !isInvalid(each),
  );
  const together = validateSubsetsTogether(accepted);
  return isInvalid(together) ? together : accepted;
}

/**
 * A record may not come from createSubset, so each one is checked again.
 */
function recreateSubsets(
  globalItemSet: readonly Item[],
  subsets: readonly ItemSubset[],
): readonly (ItemSubset | Invalid)[] {
  return subsets.map((subset) =>
    createSubset(
      globalItemSet,
      subset.kind,
      subset.items,
      subset.ownerPosition,
    ),
  );
}

/**
 * The item rules of any subset.
 *
 * @example
 * validateItems([1, 2, 3], [3, 3]).reason; // "duplicate item"
 *
 * @param name What is being checked, used in the reasons.
 */
export function validateItems(
  globalItemSet: readonly Item[],
  items: readonly Item[],
  name: string = "subset",
): Check {
  if (items.length === 0) {
    return invalid(`${name} must not be empty`);
  }
  if (hasDuplicate(items)) {
    return invalid("duplicate item");
  }
  if (!items.every((item) => globalItemSet.includes(item))) {
    return invalid("item is not in the global item set");
  }
  if (items.length === globalItemSet.length) {
    return invalid(`${name} must be smaller than the global item set`);
  }
  return VALID;
}

function validateOwner(kind: string, ownerPosition: number | null): Check {
  const isPlayerSet = kind === SubsetKind.PlayerSet;
  if (isPlayerSet && (ownerPosition === null || ownerPosition < 1)) {
    return invalid("a player set needs an owner position");
  }
  if (!isPlayerSet && ownerPosition !== null) {
    return invalid("only a player set has an owner");
  }
  return VALID;
}

function validateSubsetsTogether(subsets: readonly ItemSubset[]): Check {
  if (hasDuplicate(subsets.flatMap((subset) => subset.items))) {
    return invalid("subsets share an item");
  }
  const kinds = subsets.map((subset) => subset.kind);
  if (
    kinds.indexOf(SubsetKind.FinalAnswerSet) !==
    kinds.lastIndexOf(SubsetKind.FinalAnswerSet)
  ) {
    return invalid("only one final answer set");
  }
  const owners = subsets
    .filter((subset) => subset.kind === SubsetKind.PlayerSet)
    .map((subset) => subset.ownerPosition);
  if (hasDuplicate(owners)) {
    return invalid("only one subset per player");
  }
  return VALID;
}

function computeRemainingItemSet(
  globalItemSet: readonly Item[],
  subsets: readonly ItemSubset[],
): readonly Item[] {
  const taken = new Set(subsets.flatMap((subset) => subset.items));
  return globalItemSet.filter((item) => !taken.has(item));
}

function rejectGlobalItemSet(
  reason: string,
  globalItemSet: readonly Item[],
): never {
  const received = JSON.stringify(globalItemSet);
  throw new Error(
    `the global item set ${reason}: expected three or more distinct items, got ${received}`,
  );
}
