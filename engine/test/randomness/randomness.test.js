// Cases T, I and P: prototype/deliverable4/interaction4/randomness
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isOneTimeIn,
  pickOneOf,
  pickRandomItems,
  randomOrderOf,
} from "../../src/randomness/randomness.js";

class LowestRandomSource {
  randomInteger = (low) => low;
}

// Seeded (Park-Miller), so the distribution test gives the same result every run.
class SeededRandomSource {
  #state = 42;

  randomInteger = (low, high) => {
    this.#state = (this.#state * 48271) % 2147483647;
    return low + (this.#state % (high - low + 1));
  };
}

function pickFromSet(globalItemSet, count) {
  const { randomInteger } = new SeededRandomSource();
  return pickRandomItems(globalItemSet, count, randomInteger);
}

function assertDistinctItemsFrom(selection, globalItemSet, count) {
  assert.equal(selection.length, count);
  assert.equal(new Set(selection).size, count);
  assert.ok(selection.every((item) => globalItemSet.includes(item)));
}

describe("results", () => {
  test("T1 the smallest count picks one item of the set", () => {
    assertDistinctItemsFrom(pickFromSet([1, 3, 9], 1), [1, 3, 9], 1);
  });

  test("T2 the largest count picks all items but one", () => {
    assertDistinctItemsFrom(pickFromSet([1, 3, 9], 2), [1, 3, 9], 2);
  });

  test("T3 the lowest random values keep the set order", () => {
    const { randomInteger } = new LowestRandomSource();
    assert.deepEqual(pickRandomItems([1, 3, 9], 2, randomInteger), [1, 3]);
  });

  test("T5 the 2 items left while the items are distributed can be picked from", () => {
    assertDistinctItemsFrom(pickFromSet([1, 3], 1), [1, 3], 1);
  });

  test("T4 every item is picked roughly one third of the time", () => {
    const { randomInteger } = new SeededRandomSource();
    const picks = new Map([
      [1, 0],
      [3, 0],
      [9, 0],
    ]);
    for (let round = 0; round < 3000; round += 1) {
      const [item] = pickRandomItems([1, 3, 9], 1, randomInteger);
      picks.set(item, picks.get(item) + 1);
    }
    assert.ok([...picks.values()].every((times) => times >= 800));
  });

  test("T6 the lowest values keep the order, the highest values rotate it", () => {
    const highest = (low, high) => high;
    assert.deepEqual(
      randomOrderOf([1, 2, 3], (low) => low),
      [1, 2, 3],
    );
    assert.deepEqual(randomOrderOf([1, 2, 3], highest), [3, 1, 2]);
  });

  test("T7 every order comes up roughly one sixth of the time", () => {
    const { randomInteger } = new SeededRandomSource();
    const orders = new Map();
    for (let round = 0; round < 6000; round += 1) {
      const order = randomOrderOf([1, 2, 3], randomInteger).join(",");
      orders.set(order, (orders.get(order) ?? 0) + 1);
    }
    assert.equal(orders.size, 6);
    assert.ok([...orders.values()].every((times) => times >= 800));
  });

  test("T8 a list with one entry or none has only one order", () => {
    const highest = (low, high) => high;
    assert.deepEqual(randomOrderOf([4], highest), [4]);
    assert.deepEqual(randomOrderOf([], highest), []);
  });

  test("T9 the list passed in stays as it was", () => {
    const list = [1, 2, 3];
    randomOrderOf(list, (low, high) => high);
    assert.deepEqual(list, [1, 2, 3]);
  });

  test("the Global Item Set is not modified", () => {
    const globalItemSet = [1, 3, 9];
    pickFromSet(globalItemSet, 2);
    assert.deepEqual(globalItemSet, [1, 3, 9]);
  });
});

describe("one of a list, and 1 time in a few", () => {
  const highest = (low, high) => high;
  const lowest = new LowestRandomSource().randomInteger;

  test("T10 a list with one entry is fine here", () => {
    assert.equal(pickOneOf([7], lowest), 7);
  });

  test("T11 the lowest value picks the first entry, the highest the last", () => {
    const list = ["a", "b", "c"];
    assert.deepEqual(
      [lowest, highest].map((randomInteger) => pickOneOf(list, randomInteger)),
      ["a", "c"],
    );
  });

  test("T12 every entry has the same chance", () => {
    const { randomInteger } = new SeededRandomSource();
    const counts = { a: 0, b: 0, c: 0 };
    for (let call = 0; call < 3000; call += 1) {
      counts[pickOneOf(["a", "b", "c"], randomInteger)] += 1;
    }
    assert.ok(Object.values(counts).every((count) => count >= 800));
  });

  test("T13 the lowest value says yes, the highest says no", () => {
    assert.deepEqual(
      [lowest, highest].map((randomInteger) => isOneTimeIn(5, randomInteger)),
      [true, false],
    );
  });

  test("T14 about 1 time in 5", () => {
    const { randomInteger } = new SeededRandomSource();
    let yes = 0;
    for (let call = 0; call < 5000; call += 1) {
      yes += isOneTimeIn(5, randomInteger) ? 1 : 0;
    }
    assert.ok(yes >= 800 && yes <= 1200, `${yes}`);
  });

  test("T15 1 time in 1 is always", () => {
    const { randomInteger } = new SeededRandomSource();
    for (let call = 0; call < 100; call += 1) {
      assert.equal(isOneTimeIn(1, randomInteger), true);
    }
  });
});

describe("invalid input", () => {
  const tooLarge = "count must be smaller than the size of the set";
  const invalidCounts = [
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
});

describe("precondition failures", () => {
  const brokenSets = [
    ["P1 a set of one item", [1], /at least 2 items.*got \[1\]/],
    ["P2 an empty set", [], /at least 2 items.*got \[\]/],
    ["P3 a duplicate", [1, 1, 3], /must not contain duplicates.*got \[1,1,3\]/],
  ];

  for (const [name, globalItemSet, message] of brokenSets) {
    test(name, () => {
      assert.throws(() => pickFromSet(globalItemSet, 1), { message });
    });
  }

  test("P4 there is nothing to pick from an empty list", () => {
    const lowest = new LowestRandomSource().randomInteger;
    assert.throws(() => pickOneOf([], lowest), /list is not empty/);
  });

  test("P5 1 time in 0 means nothing", () => {
    const lowest = new LowestRandomSource().randomInteger;
    assert.throws(() => isOneTimeIn(0, lowest), /count >= 1/);
  });
});
