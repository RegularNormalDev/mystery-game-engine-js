// Cases T, I and P: prototype/deliverable4/interaction5/randomness
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isOneTimeIn,
  nextRandomInteger,
  pickOneOf,
  pickRandomItems,
  randomOrderOf,
  validateSeed,
} from "../../src/randomness/randomness.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  countsOf,
  manyCalls,
} from "../support/random-states.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import type { Invalid } from "../../src/shared/verdict.ts";
import type { Item } from "../../src/item/item-collection.ts";
import type {
  RandomChoice,
  RandomState,
} from "../../src/randomness/randomness.ts";

const SEED = 5;

/** What was chosen, with the seed 5. */
const chosenFrom = <T>(choice: RandomChoice<T> | Invalid): T =>
  neverInvalid(choice).chosen;
const pickFromSet = (
  itemSet: readonly Item[],
  count: number,
  randomState: RandomState = SEED,
): RandomChoice<readonly Item[]> | Invalid =>
  pickRandomItems(itemSet, count, randomState);

function assertDistinctItemsFrom(
  selection: readonly Item[],
  itemSet: readonly Item[],
  count: number,
): void {
  assert.equal(selection.length, count);
  assert.equal(new Set(selection).size, count);
  assert.ok(selection.every((item) => itemSet.includes(item)));
}

describe("results", () => {
  test("T1 the smallest count picks one item of the set", () => {
    assertDistinctItemsFrom(
      chosenFrom(pickFromSet([1, 3, 9], 1)),
      [1, 3, 9],
      1,
    );
  });

  test("T2 the largest count picks all items but one", () => {
    assertDistinctItemsFrom(
      chosenFrom(pickFromSet([1, 3, 9], 2)),
      [1, 3, 9],
      2,
    );
  });

  test("T3 AlwaysLowest keeps the set order", () => {
    assert.deepEqual(
      chosenFrom(pickFromSet([1, 3, 9], 2, AlwaysLowest)),
      [1, 3],
    );
  });

  test("T4 every item is picked roughly one third of the time", () => {
    const { chosen } = manyCalls(3000, (state) =>
      neverInvalid(pickRandomItems([1, 3, 9], 1, state)),
    );
    const counts = countsOf(chosen.map(([item]) => item));
    assert.equal(counts.size, 3);
    assert.ok([...counts.values()].every((times) => times >= 800));
  });

  test("T5 the 2 items left while the items are distributed can be picked from", () => {
    assertDistinctItemsFrom(chosenFrom(pickFromSet([1, 3], 1)), [1, 3], 1);
  });

  test("T6 AlwaysLowest keeps the order, AlwaysHighest rotates it", () => {
    assert.deepEqual(
      [AlwaysLowest, AlwaysHighest].map(
        (state) => randomOrderOf([1, 2, 3], state).chosen,
      ),
      [
        [1, 2, 3],
        [3, 1, 2],
      ],
    );
  });

  test("T7 every order comes up roughly one sixth of the time", () => {
    const { chosen } = manyCalls(6000, (state) =>
      randomOrderOf([1, 2, 3], state),
    );
    const counts = countsOf(chosen.map((order) => order.join(",")));
    assert.equal(counts.size, 6);
    assert.ok([...counts.values()].every((times) => times >= 800));
  });

  test("T8 a list with one entry or none has only one order", () => {
    assert.deepEqual(randomOrderOf([4], SEED).chosen, [4]);
    assert.deepEqual(randomOrderOf([], SEED).chosen, []);
  });

  test("T9 the list passed in stays as it was", () => {
    const list = [1, 2, 3];
    randomOrderOf(list, AlwaysHighest);
    assert.deepEqual(list, [1, 2, 3]);
  });

  test("the set to pick from stays as it was", () => {
    const itemSet = [1, 3, 9];
    pickFromSet(itemSet, 2);
    assert.deepEqual(itemSet, [1, 3, 9]);
  });

  test("T10 a list with one entry is fine here", () => {
    assert.equal(pickOneOf([7], SEED).chosen, 7);
  });

  test("T11 AlwaysLowest picks the first entry, AlwaysHighest the last", () => {
    assert.deepEqual(
      [AlwaysLowest, AlwaysHighest].map(
        (state) => pickOneOf(["a", "b", "c"], state).chosen,
      ),
      ["a", "c"],
    );
  });

  test("T12 every entry has the same chance", () => {
    const { chosen } = manyCalls(3000, (state) =>
      pickOneOf(["a", "b", "c"], state),
    );
    const counts = countsOf(chosen);
    assert.equal(counts.size, 3);
    assert.ok([...counts.values()].every((times) => times >= 800));
  });

  test("T13 AlwaysLowest says yes, AlwaysHighest says no", () => {
    assert.deepEqual(
      [AlwaysLowest, AlwaysHighest].map(
        (state) => isOneTimeIn(5, state).chosen,
      ),
      [true, false],
    );
  });

  test("T14 about 1 time in 5", () => {
    const { chosen } = manyCalls(5000, (state) => isOneTimeIn(5, state));
    const yes = chosen.filter(Boolean).length;
    assert.ok(yes >= 800 && yes <= 1200, `${yes}`);
  });

  test("T15 1 time in 1 is always", () => {
    const { chosen } = manyCalls(100, (state) => isOneTimeIn(1, state));
    assert.ok(chosen.every(Boolean));
  });
});

describe("the random state", () => {
  test("T16 the seed 1 gives 2, and the next random state is 48271", () => {
    assert.deepEqual(nextRandomInteger(1, 10, 1), {
      chosen: 2,
      randomState: 48271,
    });
  });

  test("T17 the published check of the generator: 399268537 after 10000 calls", () => {
    const { randomState } = manyCalls(10000, (state) =>
      nextRandomInteger(1, 10, state),
    );
    assert.equal(randomState, 399268537);
  });

  test("T18 nothing is remembered between two calls", () => {
    assert.deepEqual(
      nextRandomInteger(1, 10, SEED),
      nextRandomInteger(1, 10, SEED),
    );
  });

  test("T19 a range of one number still gives a next random state", () => {
    const choice = nextRandomInteger(7, 7, SEED);
    assert.equal(choice.chosen, 7);
    assert.equal(
      choice.randomState,
      nextRandomInteger(1, 10, SEED).randomState,
    );
  });

  test("T20 the fixed random states give the ends, and stay the same", () => {
    assert.deepEqual(
      [AlwaysLowest, AlwaysHighest].map((state) =>
        nextRandomInteger(1, 10, state),
      ),
      [
        { chosen: 1, randomState: AlwaysLowest },
        { chosen: 10, randomState: AlwaysHighest },
      ],
    );
  });

  test("T21 one number for each entry drawn, and one for a yes or no", () => {
    const afterNumbers = (count: number): RandomState =>
      manyCalls(count, (state) => nextRandomInteger(1, 10, state), SEED)
        .randomState;
    assert.deepEqual(
      [
        neverInvalid(pickRandomItems([1, 2, 3], 2, SEED)),
        randomOrderOf([1, 2, 3], SEED),
        pickOneOf(["a", "b", "c"], SEED),
        isOneTimeIn(5, SEED),
      ].map((choice) => choice.randomState),
      [afterNumbers(2), afterNumbers(3), afterNumbers(1), afterNumbers(1)],
    );
  });

  test("T22 the smallest and largest seeds and the fixed random states are seeds", () => {
    for (const seed of [1, 2147483646, AlwaysLowest, AlwaysHighest]) {
      assert.deepEqual(validateSeed(seed), { status: "Valid" }, `${seed}`);
    }
  });
});

describe("invalid input", () => {
  const tooLarge = "count must be smaller than the size of the set";
  const invalidCounts: readonly (readonly [
    name: string,
    count: number,
    reason: string,
  ])[] = [
    ["I1 a count equal to the set size", 3, tooLarge],
    ["I2 a count of zero", 0, "count must be at least 1"],
    ["I3 a count above the set size", 4, tooLarge],
  ];

  for (const [name, count, reason] of invalidCounts) {
    test(name, () => {
      assert.deepEqual(pickFromSet([1, 3, 9], count), {
        status: "Invalid",
        reason,
      });
    });
  }

  test("I4 something that is not a seed", () => {
    for (const seed of [0, -1, 2147483647, 1.5, undefined]) {
      assert.deepEqual(
        validateSeed(seed),
        {
          status: "Invalid",
          reason: "the seed must be a whole number from 1 to 2147483646",
        },
        `${seed}`,
      );
    }
  });
});

describe("precondition failures", () => {
  const brokenSets: readonly (readonly [
    name: string,
    itemSet: readonly Item[],
    message: RegExp,
  ])[] = [
    ["P1 a set of one item", [1], /at least 2 items.*got \[1\]/],
    ["P2 an empty set", [], /at least 2 items.*got \[\]/],
    ["P3 a duplicate", [1, 1, 3], /must not contain duplicates.*got \[1,1,3\]/],
  ];

  for (const [name, itemSet, message] of brokenSets) {
    test(name, () => {
      assert.throws(() => pickFromSet(itemSet, 1), { message });
    });
  }

  test("P4 there is nothing to pick from an empty list", () => {
    assert.throws(() => pickOneOf([], SEED), /list is not empty/);
  });

  test("P5 1 time in 0 means nothing", () => {
    assert.throws(() => isOneTimeIn(0, SEED), /count >= 1/);
  });

  test("P6 the lowest number is higher than the highest", () => {
    assert.throws(() => nextRandomInteger(2, 1, SEED), /low <= high/);
  });
});
