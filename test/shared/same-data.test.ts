// The comparison of plain data that validateLogFor uses.
import assert from "node:assert/strict";
import { test } from "node:test";

import { isSameData } from "../../src/shared/same-data.ts";

test("the same values are the same data, in any order of the fields", () => {
  const one = { ids: [1, 2], limits: { mainTurn: 30, response: null } };
  const other = { limits: { response: null, mainTurn: 30 }, ids: [1, 2] };
  assert.equal(isSameData(one, other), true);
});

test("a field left out is the same as an undefined one, as in a written text", () => {
  assert.equal(isSameData({ a: 1, b: undefined }, { a: 1 }), true);
  assert.equal(isSameData({ a: 1 }, { a: 1, b: undefined }), true);
});

test("any other difference counts, also the order of a list", () => {
  const different: readonly (readonly [unknown, unknown])[] = [
    [1, 2],
    [1, "1"],
    [null, undefined],
    [null, {}],
    [
      [1, 2],
      [2, 1],
    ],
    [[1], [1, 2]],
    [[1, 2], [1]],
    [[], {}],
    [[1], { 0: 1 }],
    [{ a: 1 }, { a: 2 }],
    [{ a: 1 }, { a: 1, b: null }],
    [{ a: 1, b: null }, { a: 1 }],
    [{ a: { b: 1 } }, { a: { b: 2 } }],
  ];
  for (const [one, other] of different) {
    const pair = JSON.stringify([one, other]);
    assert.equal(isSameData(one, other), false, pair);
  }
});
