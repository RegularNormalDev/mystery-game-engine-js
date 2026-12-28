// Shared setup of the guessing tests: responses, and a partition of 1 to 8
// with the Final Answer Set 1 2 and one Player Set per list.
import {
  SubsetKind,
  partitionItemSet,
} from "../../src/item/item-collection.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { Response } from "../../src/action/guessing-response.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";

export const skip: Response = { type: "Skip" };
export const show = (item: Item): Response => ({ type: "Show", item });

/** @param playerItems The Player Sets, from position 1. */
export function withPlayerSets(
  ...playerItems: readonly (readonly Item[])[]
): Partition {
  const finalAnswerSet = {
    kind: SubsetKind.FinalAnswerSet,
    items: [1, 2],
    ownerPosition: null,
  };
  const playerSets = playerItems.map((items, index) => ({
    kind: SubsetKind.PlayerSet,
    items,
    ownerPosition: index + 1,
  }));
  return neverInvalid(
    partitionItemSet([1, 2, 3, 4, 5, 6, 7, 8], [finalAnswerSet, ...playerSets]),
  );
}
