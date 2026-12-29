// Spec: prototype/deliverable4/interaction5/item/item-distribution
// Checks the set sizes, draws the Final Answer Set and gives each player a
// Player Set. It moved out of the configs, because a real match needs it (D58).
import {
  SubsetKind,
  createSubset,
  partitionItemSet,
} from "./item-collection.ts";
import { pickRandomItems } from "../randomness/randomness.ts";
import { firstBrokenRule, isInvalid, neverInvalid } from "../shared/verdict.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Check, Rule } from "../shared/verdict.ts";
import type { Item, ItemSubset, Partition } from "./item-collection.ts";

export type SetSizes = {
  readonly globalSize: number;
  readonly playerCount: number;
  /** Items in the Final Answer Set, and so in every guess. */
  readonly finalAnswerSetSize: number;
  /** Items in each Player Set. */
  readonly playerSetSize: number;
};

/** The most players a game can have (D89). The number of items has no maximum. */
export const MaxPlayers = 8;

const setSizeRules: readonly Rule<SetSizes>[] = [
  // First, because the global size can come from the number of players.
  [(sizes) => sizes.playerCount < 2, "at least 2 players are needed"],
  [(sizes) => sizes.playerCount > MaxPlayers, "at most 8 players can play"],
  [
    (sizes) => sizes.globalSize < 3,
    "global item set must have at least 3 items",
  ],
  [
    (sizes) => sizes.finalAnswerSetSize < 1,
    "final answer set must not be empty",
  ],
  // Every player always holds at least 1 item, in every game (D106).
  [(sizes) => sizes.playerSetSize < 1, "player set must not be empty"],
  [
    (sizes) =>
      sizes.finalAnswerSetSize + sizes.playerCount * sizes.playerSetSize >
      sizes.globalSize,
    "not enough items for every set",
  ],
];

/**
 * Says whether every set can get its items with these sizes.
 *
 * @example
 * validateSetSizes({ globalSize: 7, playerCount: 3, finalAnswerSetSize: 2,
 *   playerSetSize: 2 }).status; // "Invalid"
 *
 * @returns With the first broken rule as the reason.
 */
export function validateSetSizes(sizes: SetSizes): Check {
  return firstBrokenRule(sizes, setSizeRules);
}

/**
 * Draws the Final Answer Set, then a Player Set for each player from what is
 * left. The items follow from the random state, and the next one comes back
 * with the partition.
 *
 * @example
 * distributeItems({ globalSize: 10, playerCount: 3, finalAnswerSetSize: 2,
 *   playerSetSize: 2 }, AlwaysLowest).chosen; // 1 2, then 3 4, 5 6 and 7 8
 *
 * @param sizes Valid ones.
 * @throws {Error} When the sizes break a rule.
 */
export function distributeItems(
  sizes: SetSizes,
  randomState: RandomState,
): RandomChoice<Partition> {
  assertValidSizes(sizes);
  const globalItemSet = buildGlobalItemSet(sizes.globalSize);
  const finalAnswer = drawFinalAnswerSet(
    globalItemSet,
    sizes.finalAnswerSetSize,
    randomState,
  );
  const players = drawPlayerSetsAfter(finalAnswer, globalItemSet, sizes);
  // The sizes are valid and the sets share no item.
  const partition = partitionItemSet(globalItemSet, [
    finalAnswer.chosen,
    ...players.chosen,
  ]);
  return { chosen: neverInvalid(partition), randomState: players.randomState };
}

/**
 * The Player Sets, from what the Final Answer Set leaves, with the random
 * state that drawing it returned.
 */
function drawPlayerSetsAfter(
  finalAnswer: RandomChoice<ItemSubset>,
  globalItemSet: readonly Item[],
  sizes: SetSizes,
): RandomChoice<readonly ItemSubset[]> {
  const itemsLeft = globalItemSet.filter(
    (item) => !finalAnswer.chosen.items.includes(item),
  );
  return distributePlayerSets(
    globalItemSet,
    itemsLeft,
    sizes.playerCount,
    sizes.playerSetSize,
    finalAnswer.randomState,
  );
}

/**
 * The Global Item Set: the numbers from 1 to its size.
 *
 * @example
 * buildGlobalItemSet(3); // [1, 2, 3]
 *
 * @param globalSize At least 3.
 * @throws {Error} With a smaller size.
 */
export function buildGlobalItemSet(globalSize: number): readonly Item[] {
  if (globalSize < 3) {
    throw new Error(
      `global item set must have at least 3 items: expected a size of 3 or more, got ${globalSize}`,
    );
  }
  return Array.from({ length: globalSize }, (_, index) => index + 1);
}

/**
 * Draws the items to be guessed.
 *
 * @example
 * drawFinalAnswerSet([1, 2, 3], 1, AlwaysLowest).chosen.items; // [1]
 *
 * @param finalAnswerSetSize Smaller than the Global Item Set.
 */
export function drawFinalAnswerSet(
  globalItemSet: readonly Item[],
  finalAnswerSetSize: number,
  randomState: RandomState,
): RandomChoice<ItemSubset> {
  const items = neverInvalid(
    pickRandomItems(globalItemSet, finalAnswerSetSize, randomState),
  );
  const finalAnswerSet = createSubset(
    globalItemSet,
    SubsetKind.FinalAnswerSet,
    items.chosen,
  );
  return {
    chosen: neverInvalid(finalAnswerSet),
    randomState: items.randomState,
  };
}

/**
 * Draws every Player Set, so that no two share an item.
 *
 * @example
 * distributePlayerSets([1, 2, 3, 4, 5], [2, 3, 4, 5], 2, 2, AlwaysLowest).chosen; // 2 3, then 4 5
 *
 * @param itemsLeft What the Final Answer Set leaves.
 * @param playerSetSize All sets together must fit in the items left.
 * @returns One Player Set per position.
 */
export function distributePlayerSets(
  globalItemSet: readonly Item[],
  itemsLeft: readonly Item[],
  playerCount: number,
  playerSetSize: number,
  randomState: RandomState,
): RandomChoice<readonly ItemSubset[]> {
  let pool = [...itemsLeft];
  let current = randomState;
  const playerSets: ItemSubset[] = [];
  for (let position = 1; position <= playerCount; position += 1) {
    const items = drawFrom(pool, playerSetSize, current);
    pool = pool.filter((item) => !items.chosen.includes(item));
    current = items.randomState;
    playerSets.push(playerSetOf(globalItemSet, items.chosen, position));
  }
  return { chosen: playerSets, randomState: current };
}

/** The items come from the Global Item Set, so the set is always valid. */
function playerSetOf(
  globalItemSet: readonly Item[],
  items: readonly Item[],
  position: number,
): ItemSubset {
  const kind = SubsetKind.PlayerSet;
  return neverInvalid(createSubset(globalItemSet, kind, items, position));
}

/**
 * The last items are taken directly, with no random number: randomness never
 * draws a whole set.
 *
 * @param count At most the size of the pool.
 */
function drawFrom(
  pool: readonly Item[],
  count: number,
  randomState: RandomState,
): RandomChoice<readonly Item[]> {
  if (count === pool.length) {
    return { chosen: [...pool], randomState };
  }
  return neverInvalid(pickRandomItems(pool, count, randomState));
}

function assertValidSizes(sizes: SetSizes): void {
  const check = validateSetSizes(sizes);
  if (isInvalid(check)) {
    throw new Error(
      `${check.reason}: expected valid set sizes, got ${JSON.stringify(sizes)}`,
    );
  }
}
