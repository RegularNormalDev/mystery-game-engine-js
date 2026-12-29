import assert from "node:assert/strict";
import { test } from "node:test";

import { entryAt } from "../../src/shared/entry-at.ts";

test("entryAt gives the entry at a place of the list", () => {
  assert.equal(entryAt(["a", "b"], 1), "b");
});

test("entryAt refuses a place outside the list", () => {
  assert.throws(() => entryAt(["a", "b"], 2), {
    message: /expected a place from 0 to 1, got 2/,
  });
});
