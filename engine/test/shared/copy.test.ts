// The copies of the Engine (D64): changing one never changes the original.
import assert from "node:assert/strict";
import { test } from "node:test";

import { copyOf } from "../../src/shared/copy.ts";

const Kind = Object.freeze({ origin: "Main", accept: (move: unknown) => move });

test("a copy shares no record or list with the original", () => {
  const original = { chosen: { kind: Kind, move: [1, 2] }, list: [{ a: 1 }] };
  const copy = copyOf(original);
  copy.chosen.move.push(3);
  copy.list[0] = { a: 2 };
  assert.deepEqual(original, {
    chosen: { kind: Kind, move: [1, 2] },
    list: [{ a: 1 }],
  });
});

test("a kind, which holds functions, is kept as it is", () => {
  assert.equal(copyOf({ kind: Kind }).kind, Kind);
});

test("a frozen record without functions is copied, as freezing is shallow", () => {
  const original = Object.freeze({ list: [1, 2] });
  const copy = copyOf(original);
  copy.list.push(3);
  assert.deepEqual(original.list, [1, 2]);
});

test("a kind a client did not freeze is kept as it is too", () => {
  const Open = { origin: "Main", outcomeOf: () => "Won" };
  const copy = copyOf({ kind: Open, move: [1] });
  assert.equal(copy.kind, Open);
});

test("plain values are returned as they are", () => {
  assert.equal(copyOf(null), null);
  assert.equal(copyOf(7), 7);
  assert.equal(copyOf("Hidden"), "Hidden");
});
