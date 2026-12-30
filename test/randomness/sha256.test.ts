// Case H1: prototype/deliverable5/interaction3/randomness
// SHA-256 is a published standard, so Node's own one is the other check.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";

import { bytesOf, sha256 } from "../../src/randomness/sha256.ts";
import { hexOf } from "../support/random-states.ts";

describe("SHA-256", () => {
  test("H1 the published example, the text abc", () => {
    assert.equal(
      hexOf(sha256([97, 98, 99])),
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  test("every length up to three blocks gives the hash of Node", () => {
    for (let length = 0; length <= 192; length += 1) {
      const message = Array.from(
        { length },
        (_, index) => (index * 89 + length) % 256,
      );
      const expected = createHash("sha256").update(Uint8Array.from(message));
      assert.equal(hexOf(sha256(message)), expected.digest("hex"), `${length}`);
    }
  });

  test("the message passed in stays as it was", () => {
    const message = [97, 98, 99];
    sha256(message);
    assert.deepEqual(message, [97, 98, 99]);
  });
});

describe("a number as bytes", () => {
  test("the largest part is first", () => {
    assert.deepEqual(bytesOf(258, 4), [0, 0, 1, 2]);
  });

  test("a number can need more than 4 bytes", () => {
    assert.deepEqual(bytesOf(4294967296, 8), [0, 0, 0, 1, 0, 0, 0, 0]);
    assert.deepEqual(
      bytesOf(Number.MAX_SAFE_INTEGER, 8),
      [0, 31, 255, 255, 255, 255, 255, 255],
    );
  });
});
