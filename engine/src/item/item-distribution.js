// Spec: prototype/deliverable4/interaction5/item/item-distribution
// Checks the set sizes, draws the Final Answer Set and gives each player a
// Player Set. It moved out of the configs, because a real match needs it (D58).
import {
  SubsetKind,
  createSubset,
  partitionItemSet,
} from "./item-collection.js";
import { pickRandomItems } from "../randomness/randomness.js";
import { firstBrokenRule, isInvalid } from "../shared/verdict.js";

/** @typedef {import("./item-collection.js").Item} Item */
/** @typedef {import("./item-collection.js").ItemSubset} ItemSubset */
/** @typedef {import("./item-collection.js").Partition} Partition */
/** @typedef {import("../randomness/randomness.js").RandomState} RandomState */
/**
 * @template T
 * @typedef {import("../randomness/randomness.js").RandomChoice<T>} RandomChoice
 */
/** @typedef {import("../shared/verdict.js").Check} Check */
/** @typedef {import("../shared/verdict.js").Rule} Rule */
/**
 * @typedef {object} SetSizes
 * @property {number} globalSize
 * @property {number} playerCount
 * @property {number} finalAnswerSetSize Items in the Final Answer Set, and so in every guess.
 * @property {number} playerSetSize Items in each Player Set.
 */

/** The most players a game can have (D89). The number of items has no maximum. */
export const MaxPlayers = 8;

/** @type {Rule[]} */
const setSizeRules = [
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
 * @param {SetSizes} sizes
 * @returns {Check} With the first broken rule as the reason.
 */
export function validateSetSizes(sizes) {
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
 * @param {SetSizes} sizes Valid ones.
 * @param {RandomState} randomState
 * @returns {RandomChoice<Partition>}
 * @throws {Error} When the sizes break a rule.
 */
export function distributeItems(sizes, randomState) {
  assertValidSizes(sizes);
  const globalItemSet = buildGlobalItemSet(sizes.globalSize);
  const finalAnswer = drawFinalAnswerSet(
    globalItemSet,
    sizes.finalAnswerSetSize,
    randomState,
  );
  const players = drawPlayerSetsAfter(finalAnswer, globalItemSet, sizes);
  // Never Invalid: the sizes are valid and the sets share no item.
  const partition = partitionItemSet(globalItemSet, [
    finalAnswer.chosen,
    ...players.chosen,
  ]);
  return { chosen: partition, randomState: players.randomState };
}

/**
 * The Player Sets, from what the Final Answer Set leaves, with the random
 * state that drawing it returned.
 *
 * @param {RandomChoice<ItemSubset>} finalAnswer
 * @param {Item[]} globalItemSet
 * @param {SetSizes} sizes
 * @returns {RandomChoice<ItemSubset[]>}
 */
function drawPlayerSetsAfter(finalAnswer, globalItemSet, sizes) {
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
 * @param {number} globalSize At least 3.
 * @returns {Item[]}
 * @throws {Error} With a smaller size.
 */
export function buildGlobalItemSet(globalSize) {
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
 * @param {Item[]} globalItemSet
 * @param {number} finalAnswerSetSize Smaller than the Global Item Set.
 * @param {RandomState} randomState
 * @returns {RandomChoice<ItemSubset>}
 */
export function drawFinalAnswerSet(
  globalItemSet,
  finalAnswerSetSize,
  randomState,
) {
  const items = pickRandomItems(globalItemSet, finalAnswerSetSize, randomState);
  const finalAnswerSet = createSubset(
    globalItemSet,
    SubsetKind.FinalAnswerSet,
    items.chosen,
  );
  return { chosen: finalAnswerSet, randomState: items.randomState };
}

/**
 * Draws every Player Set, so that no two share an item.
 *
 * @example
 * distributePlayerSets([1, 2, 3, 4, 5], [2, 3, 4, 5], 2, 2, AlwaysLowest).chosen; // 2 3, then 4 5
 *
 * @param {Item[]} globalItemSet
 * @param {Item[]} itemsLeft What the Final Answer Set leaves.
 * @param {number} playerCount
 * @param {number} playerSetSize All sets together must fit in the items left.
 * @param {RandomState} randomState
 * @returns {RandomChoice<ItemSubset[]>} One Player Set per position.
 */
export function distributePlayerSets(
  globalItemSet,
  itemsLeft,
  playerCount,
  playerSetSize,
  randomState,
) {
  let pool = [...itemsLeft];
  let current = randomState;
  const playerSets = [];
  for (let position = 1; position <= playerCount; position += 1) {
    const items = drawFrom(pool, playerSetSize, current);
    pool = pool.filter((item) => !items.chosen.includes(item));
    current = items.randomState;
    const kind = SubsetKind.PlayerSet;
    playerSets.push(createSubset(globalItemSet, kind, items.chosen, position));
  }
  return { chosen: playerSets, randomState: current };
}

/**
 * The last items are taken directly, with no random number: randomness never
 * draws a whole set.
 *
 * @param {Item[]} pool
 * @param {number} count At most the size of the pool.
 * @param {RandomState} randomState
 * @returns {RandomChoice<Item[]>}
 */
function drawFrom(pool, count, randomState) {
  if (count === pool.length) {
    return { chosen: [...pool], randomState };
  }
  return pickRandomItems(pool, count, randomState);
}

/** @param {SetSizes} sizes */
function assertValidSizes(sizes) {
  const check = validateSetSizes(sizes);
  if (isInvalid(check)) {
    throw new Error(
      `${check.reason}: expected valid set sizes, got ${JSON.stringify(sizes)}`,
    );
  }
}
