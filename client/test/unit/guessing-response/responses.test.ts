import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { ResponseType } from "mystery-game-engine";

import { clientResponseFor } from "../../../src/guessing-response/responses.ts";

const show = (item: number) => ({ type: ResponseType.Show, item });
const skip = { type: ResponseType.Skip };

describe("clientResponseFor", () => {
  test("valid takes the engine's first allowed move", () => {
    const valid = clientResponseFor("valid");
    assert.deepEqual(valid({ allowedMoves: [show(4), show(3)] }), show(4));
    assert.deepEqual(valid({ allowedMoves: [skip] }), skip);
  });
  test("skip and outside are what the engine may refuse", () => {
    const player = { allowedMoves: [show(4)] };
    assert.deepEqual(clientResponseFor("skip")(player), skip);
    assert.deepEqual(clientResponseFor("outside")(player), show(0));
  });
});
