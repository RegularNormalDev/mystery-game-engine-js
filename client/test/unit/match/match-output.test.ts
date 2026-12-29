import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GuessAction, Hidden } from "mystery-game-engine";

import { formatTurn, shownToYou } from "../../../src/match/match-output.ts";
import type { GuessOutcome, PlayedTurn } from "mystery-game-engine";

const turn = (outcome: unknown): PlayedTurn => ({
  position: 2,
  action: { kind: GuessAction, actorPosition: 2 },
  move: [1, 4],
  outcome,
});

describe("a finished turn", () => {
  test("keeps another player's shown item hidden", () => {
    const outcome = { skippedBy: [3], shownBy: 4, shownItem: Hidden };
    assert.equal(
      formatTurn(turn(outcome)),
      "Player 2 guesses 1 4: player 3 skips, player 4 shows an item",
    );
  });

  test("says when everyone skipped", () => {
    const outcome = { skippedBy: [3, 1], shownBy: null, shownItem: null };
    assert.equal(
      formatTurn(turn(outcome)),
      "Player 2 guesses 1 4: player 3 skips, player 1 skips",
    );
  });

  test("a main turn whose time ran out has no action and no move", () => {
    const lost: PlayedTurn = {
      position: 3,
      action: null,
      move: null,
      outcome: "OutOfTime",
    };
    assert.equal(
      formatTurn(lost),
      "Player 3 ran out of time and lost the turn.",
    );
  });
});

describe("what was shown to the client", () => {
  const view = (playedTurns: readonly PlayedTurn[]) => ({
    player: { position: 2, playedTurns },
  });
  const guessBy = (
    actorPosition: number,
    shownBy: number | null,
    shownItem: GuessOutcome["shownItem"],
  ): PlayedTurn => ({
    position: actorPosition,
    action: { kind: GuessAction, actorPosition },
    move: [1, 4],
    outcome: { skippedBy: [], shownBy, shownItem },
  });

  test("nothing before any guess", () => {
    assert.deepEqual(shownToYou(view([])), []);
  });

  test("the items shown to the client's own guesses", () => {
    const turns = [guessBy(2, 3, 4), guessBy(2, null, null), guessBy(2, 1, 1)];
    assert.deepEqual(shownToYou(view(turns)), [
      "4 by player 3",
      "1 by player 1",
    ]);
  });

  test("an item shown again by the same player is listed once", () => {
    const turns = [guessBy(2, 4, 8), guessBy(2, 1, 7), guessBy(2, 4, 8)];
    assert.deepEqual(shownToYou(view(turns)), [
      "8 by player 4",
      "7 by player 1",
    ]);
  });

  test("leaves out the guesses of others and lost turns", () => {
    const lost: PlayedTurn = {
      position: 2,
      action: null,
      move: null,
      outcome: "OutOfTime",
    };
    assert.deepEqual(shownToYou(view([guessBy(3, 2, Hidden), lost])), []);
  });
});
