// Cases T, I and P: prototype/deliverable5/interaction4/item/item-distribution
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  buildGlobalItemSet,
  distributeItems,
  distributePlayerSets,
  validateSetSizes,
} from "../../src/item/item-distribution.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { SetSizes } from "../../src/item/item-distribution.ts";
import type { RandomState } from "../../src/randomness/randomness.ts";
import {
  AlwaysLowest,
  countsOf,
  manyCalls,
  stateOfSeed,
} from "../support/random-states.ts";

/** The partition, with the random state of a case. */
const partitionOf = (
  setSizes: SetSizes,
  randomState: RandomState = AlwaysLowest,
): Partition => distributeItems(setSizes, randomState).chosen;

const sizes = {
  globalSize: 10,
  finalAnswerSetSize: 2,
  playerCount: 3,
  playerSetSize: 2,
};

const smallest = {
  globalSize: 3,
  finalAnswerSetSize: 1,
  playerCount: 2,
  playerSetSize: 1,
};

const itemsOf = (partition: Partition): readonly (readonly Item[])[] =>
  partition.subsets.map((subset) => subset.items);

type InvalidSizes = readonly [
  what: string,
  changes: Partial<SetSizes>,
  reason: string,
];

const invalidSizes: readonly InvalidSizes[] = [
  [
    "two items",
    { globalSize: 2 },
    "global item set must have at least 3 items",
  ],
  ["one player", { playerCount: 1 }, "at least 2 players are needed"],
  ["empty sets", { playerSetSize: 0 }, "player set must not be empty"],
  [
    "too many items to distribute",
    { globalSize: 7 },
    "not enough items for every set",
  ],
  [
    "an empty final answer set",
    { finalAnswerSetSize: 0 },
    "final answer set must not be empty",
  ],
];

/** Enough items, but one player more than the maximum. */
const tooManyPlayers: InvalidSizes = [
  "nine players",
  { playerCount: 9, globalSize: 20 },
  "at most 8 players can play",
];

describe("distributing the items", () => {
  test("T1 every set has its size and shares nothing", () => {
    const partition = partitionOf(sizes, stateOfSeed(5));
    const all = itemsOf(partition).flat();
    assert.deepEqual(
      itemsOf(partition).map((items) => items.length),
      [2, 2, 2, 2],
    );
    assert.equal(new Set(all).size, 8);
    assert.equal(partition.remainingItemSet.length, 2);
  });

  test("T2 the Final Answer Set comes first, then position 1", () => {
    const partition = partitionOf(sizes);
    assert.deepEqual(itemsOf(partition), [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
    ]);
    assert.deepEqual(partition.remainingItemSet, [9, 10]);
  });

  test("T3 the last player may get the last items", () => {
    const partition = partitionOf({ ...sizes, globalSize: 8 });
    assert.deepEqual(itemsOf(partition).at(-1), [7, 8]);
    assert.deepEqual(partition.remainingItemSet, []);
  });

  test("T4 the smallest game gives one item to each set", () => {
    const partition = partitionOf(smallest);
    assert.deepEqual(itemsOf(partition), [[1], [2], [3]]);
    assert.deepEqual(partition.remainingItemSet, []);
  });

  test("T6 the largest number of players", () => {
    const largest = { ...sizes, playerCount: 8, globalSize: 18 };
    const partition = partitionOf(largest);
    const playerSets = itemsOf(partition).slice(1);
    assert.equal(playerSets.length, 8);
    assert.ok(playerSets.every((items) => items.length === 2));
    assert.deepEqual(partition.remainingItemSet, []);
  });

  test("T5 no item is likelier to be in the Final Answer Set", () => {
    const { chosen } = manyCalls(3000, (state) =>
      distributeItems(sizes, state),
    );
    const counts = countsOf(
      chosen.flatMap((partition) => itemsOf(partition)[0]),
    );
    assert.equal(counts.size, 10);
    assert.ok(Math.min(...counts.values()) >= 450);
  });

  test("T7 the seed 5 gives the same sets in every language", () => {
    const first = distributeItems(sizes, stateOfSeed(5));
    const second = distributeItems(sizes, stateOfSeed(5));
    assert.deepEqual(itemsOf(first.chosen), [
      [4, 9],
      [7, 8],
      [2, 6],
      [5, 1],
    ]);
    assert.deepEqual(second, first);
  });

  test("Player Sets are drawn from the items left only", () => {
    const sets = distributePlayerSets(
      [1, 2, 3, 4, 5],
      [2, 3, 4, 5],
      2,
      2,
      AlwaysLowest,
    ).chosen;
    assert.deepEqual(
      sets.map((set) => [set.ownerPosition, set.items]),
      [
        [1, [2, 3]],
        [2, [4, 5]],
      ],
    );
  });
});

describe("invalid sizes", () => {
  const ids = ["I1", "I2", "I4", "I5", "I3"];
  invalidSizes.forEach(([what, changes, reason], index) => {
    test(`${ids[index]} ${what}`, () => {
      assert.deepEqual(validateSetSizes({ ...sizes, ...changes }), {
        status: "Invalid",
        reason,
      });
    });
  });

  test("I6 at most 8 players, even with enough items", () => {
    const [, changes, reason] = tooManyPlayers;
    assert.deepEqual(validateSetSizes({ ...sizes, ...changes }), {
      status: "Invalid",
      reason,
    });
  });
});

describe("precondition failures", () => {
  test("P1 invalid sizes are not distributed", () => {
    assert.throws(
      () => distributeItems({ ...sizes, globalSize: 7 }, AlwaysLowest),
      { message: /not enough items for every set/ },
    );
  });

  test("P2 a Global Item Set needs 3 items", () => {
    assert.throws(() => buildGlobalItemSet(2), {
      message: /global item set must have at least 3 items/,
    });
  });
});
