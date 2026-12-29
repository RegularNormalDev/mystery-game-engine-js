// The sets a user types for a command, created with the engine's rules.
import { createSubset, isInvalid } from "mystery-game-engine";
import type { Invalid, Item, ItemSubset } from "mystery-game-engine";

/**
 * @example
 * createSubsets([1, 2, 3], [{ kind: "PlayerSet", items: [2], ownerPosition: 1 }]);
 *
 * @returns The subsets, or the first thing the engine says is invalid.
 */
export function createSubsets(
  globalItemSet: readonly Item[],
  records: readonly ItemSubset[],
): readonly ItemSubset[] | Invalid {
  const made = records.map(({ kind, items, ownerPosition }) =>
    createSubset(globalItemSet, kind, items, ownerPosition),
  );
  return (
    made.find(isInvalid) ??
    made.filter((each): each is ItemSubset => !isInvalid(each))
  );
}
