import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Hidden } from "mystery-game-engine";

import {
  formatResponses,
  formatSets,
  formatShown,
} from "../../../../src/shared/round/guess-round.js";
import { partition } from "../../../support/round-sets.js";

describe("results of a round with a guess", () => {
  test("the sets are listed, then the Remaining Item Set", () => {
    assert.deepEqual(formatSets(partition), [
      "Final Answer Set: 7",
      "Player 1 set: 1 2",
      "Player 2 set: 3 4",
      "Remaining Item Set: 5 6",
    ]);
  });

  test("an empty Remaining Item Set is named, not left blank", () => {
    const lines = formatSets({ ...partition, remainingItemSet: [] });
    assert.equal(lines.at(-1), "Remaining Item Set: (none)");
  });

  test("a shown item names the item and the player", () => {
    assert.equal(formatShown(2, 7), "Shown: 7 by player 2");
  });

  test("when every player skipped, nothing is shown", () => {
    assert.equal(
      formatShown(null, null),
      "Shown: nothing, every player skipped",
    );
  });
});

describe("the responses to a guess", () => {
  test("who skipped, then who showed what, in the order they responded", () => {
    assert.deepEqual(
      formatResponses({ skippedBy: [2, 3], shownBy: 4, shownItem: 7 }),
      ["Player 2 skips", "Player 3 skips", "Player 4 shows 7"],
    );
  });

  test("an item the client may not know stays hidden", () => {
    const outcome = { skippedBy: [], shownBy: 3, shownItem: Hidden };
    assert.deepEqual(formatResponses(outcome), ["Player 3 shows an item"]);
    assert.equal(formatShown(3, Hidden), "Shown: a hidden item by player 3");
  });

  test("when every player skipped, there is no shown line", () => {
    const outcome = { skippedBy: [2], shownBy: null, shownItem: null };
    assert.deepEqual(formatResponses(outcome), ["Player 2 skips"]);
  });
});
