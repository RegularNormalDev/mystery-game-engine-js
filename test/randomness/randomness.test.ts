// Cases T, H, N, I and P: prototype/deliverable5/interaction4/randomness
// Case H1 is in sha256.test.ts.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  bytesToHash,
  firstRandomState,
  isOneTimeIn,
  nextRandomInteger,
  pickOneOf,
  pickRandomItems,
  randomOrderOf,
  randomValueOf,
  seedOf,
  validateRandomState,
  validateSeed,
} from "../../src/randomness/randomness.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  countsOf,
  hexOf,
  manyCalls,
  shortSeed,
  stateOfSeed,
} from "../support/random-states.ts";
import { invalidReason } from "../support/verdicts.ts";
import { sha256 } from "../../src/randomness/sha256.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import type { Invalid } from "../../src/shared/verdict.ts";
import type { Item } from "../../src/item/item-collection.ts";
import type {
  RandomChoice,
  RandomState,
} from "../../src/randomness/randomness.ts";

/** The first random state of the seed 5. */
const SEED = stateOfSeed(5);
/** The seed `S`: its bytes are the numbers from 0 to 31, so a mistake in their order shows. */
const S = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
/** The largest number that one value can give, plus 1. */
const VALUES = 4294967296;

/** How many hashes are used; the test fails for a fixed random state, which has no counter. */
function counterOf(randomState: RandomState): number {
  assert.ok(typeof randomState === "object");
  return randomState.counter;
}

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
  test("T16 the seed 1 gives 10, and the counter goes up", () => {
    assert.deepEqual(nextRandomInteger(1, 10, stateOfSeed(1)), {
      chosen: 10,
      randomState: { seed: shortSeed(1), counter: 1 },
    });
  });

  test("T18 nothing is remembered between two calls", () => {
    for (const choice of [1, 2].map(() => nextRandomInteger(1, 10, SEED))) {
      assert.deepEqual(choice, {
        chosen: 4,
        randomState: { seed: shortSeed(5), counter: 1 },
      });
    }
  });

  test("T19 a range of one number uses a hash too", () => {
    assert.deepEqual(nextRandomInteger(7, 7, SEED), {
      chosen: 7,
      randomState: { seed: shortSeed(5), counter: 1 },
    });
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

  test("T21 one hash for each entry drawn, and one for a yes or no", () => {
    assert.deepEqual(
      [
        neverInvalid(pickRandomItems([1, 2, 3], 2, SEED)),
        randomOrderOf([1, 2, 3], SEED),
        pickOneOf(["a", "b", "c"], SEED),
        isOneTimeIn(5, SEED),
      ].map((choice) => counterOf(choice.randomState)),
      [2, 3, 1, 1],
    );
  });

  test("T22 any text of the right form and the fixed random states are seeds", () => {
    const zeros = "0".repeat(64);
    const largest = "f".repeat(64);
    for (const seed of [S, zeros, largest, AlwaysLowest, AlwaysHighest]) {
      assert.deepEqual(validateSeed(seed), { status: "Valid" }, seed);
    }
  });

  test("T23 a game starts with its seed and the counter 0", () => {
    assert.deepEqual([S, AlwaysLowest, AlwaysHighest].map(firstRandomState), [
      { seed: S, counter: 0 },
      AlwaysLowest,
      AlwaysHighest,
    ]);
  });

  test("T24 a value that is left over is refused, and the next hash is used", () => {
    const at = (counter: number) => ({ seed: shortSeed(1), counter });
    assert.deepEqual(
      [at(3), at(4)].map(randomValueOf),
      [3926365820, 3733788964],
    );
    assert.deepEqual(nextRandomInteger(1, 3000000000, at(3)), {
      chosen: 1068468023,
      randomState: at(6),
    });
  });

  test("T25 a seed with a counter, and the fixed ones, are random states", () => {
    const states = [
      ...[0, 258, 9007199254740991].map((counter) => ({ seed: S, counter })),
      AlwaysLowest,
      AlwaysHighest,
    ];
    for (const state of states) {
      assert.deepEqual(
        validateRandomState(state),
        { status: "Valid" },
        JSON.stringify(state),
      );
    }
  });

  test("T26 the seed of the game that a random state belongs to", () => {
    const states = [{ seed: S, counter: 258 }, AlwaysLowest, AlwaysHighest];
    assert.deepEqual(states.map(seedOf), [S, AlwaysLowest, AlwaysHighest]);
  });

  test("the random state passed in stays as it was", () => {
    const given = stateOfSeed(5);
    nextRandomInteger(1, 10, given);
    assert.deepEqual(given, { seed: shortSeed(5), counter: 0 });
  });
});

describe("the check vectors: from the random state to a value", () => {
  const lastBytes: readonly (readonly [
    name: string,
    counter: number,
    bytes: readonly number[],
  ])[] = [
    ["H2 the counter 0", 0, [0, 0, 0, 0, 0, 0, 0, 0]],
    ["H3 the counter 258", 258, [0, 0, 0, 0, 0, 0, 1, 2]],
    ["H4 the counter 4294967296", VALUES, [0, 0, 0, 1, 0, 0, 0, 0]],
  ];

  for (const [name, counter, bytes] of lastBytes) {
    test(`${name}: the bytes of the seed, and then the ones of the counter`, () => {
      const from0To31 = Array.from({ length: 32 }, (_, index) => index);
      assert.deepEqual(bytesToHash({ seed: S, counter }), [
        ...from0To31,
        ...bytes,
      ]);
    });
  }

  const values: readonly (readonly [
    name: string,
    seed: string,
    counter: number,
    hash: string,
    value: number,
  ])[] = [
    [
      "H5",
      S,
      0,
      "a9d6e500293a88bd38cbe213d07ab71f8cb2258552072a01bdf1c40be527f4d0",
      2849432832,
    ],
    [
      "H6",
      S,
      1,
      "6061c4386d7a1788ba52e2e8b2ee6fe6137644ec75a70bf7042cfd67a1e57bd3",
      1617019960,
    ],
    [
      "H7",
      S,
      258,
      "c9651fe15985e65a819a4ab80216ab29623d962a7d120b697bc3d25eb60c2c5e",
      3378847713,
    ],
    [
      "H8",
      S,
      VALUES,
      "2bff74e8daa80f566e165f1b023696f53e0d5031f92b98e75faa83f30b31d035",
      738161896,
    ],
    [
      "H9",
      shortSeed(1),
      0,
      "2905e7f7863ab6965a31a4af435917c7692a46b13526a0706c2274cab2470adf",
      688252919,
    ],
  ];

  for (const [name, seed, counter, hash, value] of values) {
    test(`${name} the hash and the value of the counter ${counter}`, () => {
      const state = { seed, counter };
      assert.equal(hexOf(sha256(bytesToHash(state))), hash);
      assert.equal(randomValueOf(state), value);
    });
  }
});

describe("the check vectors: from a seed to numbers", () => {
  /** The numbers from `low` to `high`, one after the other, and the counter after them. */
  function numbersFrom(
    first: RandomState,
    times: number,
    low: number,
    high: number,
  ) {
    const { chosen, randomState } = manyCalls(
      times,
      (state) => nextRandomInteger(low, high, state),
      first,
    );
    const sum = chosen.reduce((total, number) => total + number, 0);
    return { chosen, sum, counter: counterOf(randomState) };
  }

  test("N1 ten numbers from 1 to 10", () => {
    const { chosen, counter } = numbersFrom(firstRandomState(S), 10, 1, 10);
    assert.deepEqual(chosen, [3, 1, 10, 4, 10, 4, 4, 9, 6, 2]);
    assert.equal(counter, 10);
  });

  test("N2 with the largest range nothing is left over", () => {
    const first = firstRandomState(S);
    const { chosen, counter } = numbersFrom(first, 3, 0, VALUES - 1);
    assert.deepEqual(chosen, [2849432832, 1617019960, 1936040059]);
    assert.equal(counter, 3);
  });

  test("N3 a large range, where some values are refused", () => {
    const first = stateOfSeed(1);
    const { chosen } = numbersFrom(first, 6, 1, 3000000000);
    assert.deepEqual(
      chosen,
      [688252920, 1689221072, 2591467256, 1068468023, 2967833164, 645393994],
    );
    const counters = [1, 2, 3, 4, 5, 6].map(
      (times) => numbersFrom(first, times, 1, 3000000000).counter,
    );
    assert.deepEqual(counters, [1, 2, 3, 6, 8, 10]);
  });

  test("N4 many numbers from 1 to 10", () => {
    const numbers = numbersFrom(stateOfSeed(1), 10000, 1, 10);
    assert.equal(numbers.sum, 55240);
    assert.equal(numbers.chosen.at(-1), 3);
    assert.equal(numbers.counter, 10000);
  });

  test("N5 many numbers of a large range", () => {
    const numbers = numbersFrom(stateOfSeed(1), 1000, 1, 3000000000);
    assert.equal(numbers.sum, 1487387749067);
    assert.equal(numbers.chosen.at(-1), 2588600805);
    assert.equal(numbers.counter, 1459);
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

  const notASeed = {
    status: "Invalid",
    reason:
      "the seed must be a text of 64 characters, each one from 0 to 9 or from a to f",
  };

  test("I4 a text with another form is not a seed", () => {
    const zeros = (count: number): string => "0".repeat(count);
    const texts = [
      zeros(63),
      zeros(65),
      S.toUpperCase(),
      `0x${zeros(62)}`,
      `${zeros(63)}g`,
      ` ${zeros(63)}`,
      `${zeros(64)}\n`,
      "",
    ];
    for (const seed of texts) {
      assert.deepEqual(validateSeed(seed), notASeed, JSON.stringify(seed));
    }
  });

  test("I5 something that is not a text is not a seed", () => {
    const bytes = Array.from({ length: 32 }, () => 0);
    for (const seed of [5, bytes, null, undefined]) {
      assert.deepEqual(validateSeed(seed), notASeed, JSON.stringify(seed));
    }
  });
});

describe("a random state that comes from outside", () => {
  const reasonFor = (randomState: unknown): string =>
    invalidReason(validateRandomState(randomState));

  test("I6 a counter that is not a whole number from 0 to 2^53 - 1", () => {
    for (const counter of [-1, 1.5, 9007199254740992, null, "3"]) {
      assert.equal(
        reasonFor({ seed: S, counter }),
        "the counter must be a whole number from 0 to 9007199254740991",
        JSON.stringify(counter),
      );
    }
  });

  test("I7 something that is not a seed with a counter", () => {
    const refused = [
      S,
      { seed: S },
      { seed: S, counter: 0, step: 1 },
      { seed: S.toUpperCase(), counter: 0 },
      { seed: AlwaysLowest, counter: 0 },
      5,
      null,
    ];
    for (const randomState of refused) {
      assert.equal(
        reasonFor(randomState),
        "the random state must have a seed and a counter",
        JSON.stringify(randomState),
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

  test("P7 the range has more numbers than one value can have", () => {
    assert.throws(
      () => nextRandomInteger(0, VALUES, SEED),
      /rangeSize <= RandomValueCount/,
    );
  });
});
