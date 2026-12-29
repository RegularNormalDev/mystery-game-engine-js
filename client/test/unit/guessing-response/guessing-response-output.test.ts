import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatGuessingResponseReport,
  formatGuessingScenarioReport,
} from "../../../src/guessing-response/guessing-response-output.ts";
import { partition } from "../../support/game-sets.ts";
import { itemAt } from "../../support/item-at.ts";

import { GuessAction } from "mystery-game-engine";
import type { GuessOutcome, PlayedTurn } from "mystery-game-engine";
import type { GuessingResponseReport } from "../../../src/guessing-response/guessing-response-output.ts";

// Reports as the engine's runScale gives them, with only what is printed.
const sizes = {
  globalSize: 6,
  finalAnswerSetSize: 1,
  playerCount: 2,
  playerSetSize: 2,
};
const guessOf2 = (
  outcome: Pick<GuessOutcome, "shownBy" | "shownItem">,
): PlayedTurn => ({
  position: 1,
  action: { kind: GuessAction, actorPosition: 1 },
  move: [2],
  outcome,
});
const shown: GuessingResponseReport = {
  sizes,
  status: "Completed",
  reason: null,
  partition,
  playedTurns: [guessOf2({ shownBy: 1, shownItem: 2 })],
};
const nobodyShowed: GuessingResponseReport = {
  ...shown,
  playedTurns: [guessOf2({ shownBy: null, shownItem: null })],
};
const invalid: GuessingResponseReport = {
  sizes: { ...sizes, playerCount: 1 },
  status: "Invalid",
  reason: "guess must not be empty",
  partition: null,
  playedTurns: null,
};

describe("guessing response output", () => {
  test("a completed scenario shows the sets, the guess and who showed", () => {
    assert.deepEqual(formatGuessingScenarioReport(shown), [
      "Status: Completed",
      "Final Answer Set: 7",
      "Player 1 set: 1 2",
      "Player 2 set: 3 4",
      "Remaining Item Set: 5 6",
      "Guess: 2",
      "Shown: 2 by player 1",
    ]);
  });

  test("a scenario where everyone skipped says nothing was shown", () => {
    const lines = formatGuessingScenarioReport(nobodyShowed);
    assert.equal(lines.at(-1), "Shown: nothing, every player skipped");
  });

  test("an invalid scenario shows only its reason", () => {
    assert.deepEqual(formatGuessingScenarioReport(invalid), [
      "Status: Invalid",
      "Reason: guess must not be empty",
    ]);
  });

  test("a scale report keeps invalid rows and dashes for no response", () => {
    const lines = formatGuessingResponseReport([shown, nobodyShowed, invalid]);
    assert.equal(lines.length, 4);
    assert.match(
      itemAt(lines, 0),
      /^global\s+final answer set\s+players\s+player set\s+status\s+shown by\s+item\s+reason/,
    );
    assert.match(itemAt(lines, 1), /^6\s+1\s+2\s+2\s+Completed\s+1\s+2$/);
    assert.match(itemAt(lines, 2), /^6\s+1\s+2\s+2\s+Completed\s+-\s+-$/);
    assert.match(
      itemAt(lines, 3),
      /Invalid\s+-\s+-\s+guess must not be empty$/,
    );
  });
});
