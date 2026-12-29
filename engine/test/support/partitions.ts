// Hand-built partitions for the guess tests.
import {
  SubsetKind,
  partitionItemSet,
} from "../../src/item/item-collection.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";

export const tenItems = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** A partition with a Final Answer Set and one Player Set per list. */
export function partitionOf(
  globalItemSet: readonly Item[],
  finalAnswer: readonly Item[],
  ...playerItems: readonly (readonly Item[])[]
): Partition {
  const finalAnswerSet = {
    kind: SubsetKind.FinalAnswerSet,
    items: finalAnswer,
    ownerPosition: null,
  };
  const playerSets = playerItems.map((items, index) => ({
    kind: SubsetKind.PlayerSet,
    items,
    ownerPosition: index + 1,
  }));
  return neverInvalid(
    partitionItemSet(globalItemSet, [finalAnswerSet, ...playerSets]),
  );
}

/**
 * The partition P of the match and turn cases: Final Answer Set [1, 2], three
 * Player Sets, and [9, 10] left over.
 */
export const threePlayerPartition = partitionOf(
  tenItems,
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
);
