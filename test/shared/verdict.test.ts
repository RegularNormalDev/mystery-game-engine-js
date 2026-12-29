import assert from "node:assert/strict";
import { test } from "node:test";

import {
  VALID,
  invalid,
  isInvalid,
  neverInvalid,
} from "../../src/shared/verdict.ts";

test("isInvalid is true for an Invalid value and false for a valid one", () => {
  assert.equal(isInvalid(invalid("duplicate item")), true);
  assert.equal(isInvalid(VALID), false);
  assert.equal(isInvalid({ items: [1, 2] }), false);
});

test("neverInvalid gives a valid result, and never hides an Invalid one", () => {
  assert.deepEqual(neverInvalid([1, 2]), [1, 2]);
  assert.throws(() => neverInvalid(invalid("duplicate item")), {
    message: /^duplicate item: expected a valid result/,
  });
});
