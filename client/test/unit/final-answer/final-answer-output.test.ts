import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatScaleReport,
  formatScenarioReport,
} from "../../../src/final-answer/final-answer-output.ts";
import { itemAt } from "../../support/item-at.ts";

import type { FinalAnswerReport } from "../../../src/final-answer/final-answer-output.ts";

// Reports as the engine's runScale gives them, with only what is printed.
const completed: FinalAnswerReport = {
  sizes: {
    globalSize: 5,
    finalAnswerSetSize: 2,
    playerCount: 2,
    playerSetSize: 1,
  },
  status: "Completed",
  reason: null,
  players: [
    { position: 1, status: "Winner" },
    { position: 2, status: "Active" },
  ],
};
const invalid: FinalAnswerReport = {
  sizes: {
    globalSize: 5,
    finalAnswerSetSize: 2,
    playerCount: 1,
    playerSetSize: 1,
  },
  status: "Invalid",
  reason: "at least 2 players are needed",
  players: null,
};

describe("final answer output", () => {
  test("a completed scenario shows the client and the winner", () => {
    assert.deepEqual(formatScenarioReport(completed), [
      "Status: Completed",
      "Client (player 1): Winner",
      "Winner: player 1",
    ]);
  });

  test("an invalid scenario shows its reason", () => {
    assert.deepEqual(formatScenarioReport(invalid), [
      "Status: Invalid",
      "Reason: at least 2 players are needed",
    ]);
  });

  test("a scale report keeps invalid rows with their reason", () => {
    const lines = formatScaleReport([completed, invalid]);
    assert.equal(lines.length, 3);
    assert.match(
      itemAt(lines, 0),
      /^global\s+final answer set\s+players\s+status/,
    );
    assert.match(itemAt(lines, 1), /^5\s+2\s+2\s+Completed\s+Winner\s+1$/);
    assert.match(
      itemAt(lines, 2),
      /Invalid\s+-\s+-\s+at least 2 players are needed$/,
    );
  });
});
