import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  LARGEST_SEED,
  randomSeed,
  seedOf,
} from "../../../../src/shared/round/seed.js";

describe("seedOf", () => {
  test("keeps the seed that was typed, so the round repeats", () => {
    assert.equal(seedOf(7), 7);
  });

  test("passes on a seed the engine will refuse, so the engine says why", () => {
    assert.equal(seedOf(0), 0);
  });

  test("draws a seed the engine accepts when none was typed", () => {
    const seed = seedOf(undefined);
    assert.ok(Number.isInteger(seed) && seed >= 1 && seed <= LARGEST_SEED);
  });
});

describe("randomSeed", () => {
  test("stays within the largest seed it is given", () => {
    for (let draw = 0; draw < 200; draw += 1) {
      const seed = randomSeed(3);
      assert.ok([1, 2, 3].includes(seed), `${seed}`);
    }
  });

  test("is not the same every time", () => {
    const seeds = new Set(Array.from({ length: 20 }, () => randomSeed()));
    assert.ok(seeds.size > 1);
  });
});
