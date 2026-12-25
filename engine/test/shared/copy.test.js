// The copies of the Engine (D64): changing one never changes the original.
import assert from "node:assert/strict";
import { test } from "node:test";

import { copyOf } from "../../src/shared/copy.js";

const Kind = Object.freeze({ origin: "Main", accept: (move) => move });

test("a copy shares no record or list with the original", () => {
  const original = { chosen: { kind: Kind, move: [1, 2] }, list: [{ a: 1 }] };
  const copy = copyOf(original);
  copy.chosen.move.push(3);
  copy.list[0].a = 2;
  assert.deepEqual(original, {
    chosen: { kind: Kind, move: [1, 2] },
    list: [{ a: 1 }],
  });
});

test("a frozen value, such as a kind with functions, is kept as it is", () => {
  assert.equal(copyOf({ kind: Kind }).kind, Kind);
});

test("plain values are returned as they are", () => {
  assert.equal(copyOf(null), null);
  assert.equal(copyOf(7), 7);
  assert.equal(copyOf("Hidden"), "Hidden");
});
