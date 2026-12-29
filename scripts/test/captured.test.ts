import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { captured } from "../captured.ts";

describe("captured", () => {
  test("gives the group of every match, in order, and nothing without a match", () => {
    assert.deepEqual(captured("a=1 b=2", /(\w)=/g), ["a", "b"]);
    assert.deepEqual(captured("nothing", /(\w)=/g), []);
  });
});
