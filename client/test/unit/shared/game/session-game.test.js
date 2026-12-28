import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FinalAnswerAction,
  FinalAnswerOutcome,
  GuessAction,
  PlayerStatus,
} from "mystery-game-engine";

import { reportWinner } from "../../../../src/shared/game/session-game.js";
import { NO_ANIMATION } from "../../../../src/shared/view/animation.js";
import { FakeTerminal } from "../../../support/fake-terminal.js";

const LAST_PLAYER =
  "Player 2 is the last player left and wins without answering.";

/**
 * The last view of a 2-player game won by position 2, after these turns.
 *
 * @param {object[]} playedTurns
 */
function wonBy2(playedTurns) {
  return {
    player: {
      finalAnswerSet: [3],
      players: [
        { position: 1, status: PlayerStatus.Eliminated },
        { position: 2, status: PlayerStatus.Winner },
      ],
      playedTurns,
    },
  };
}

/** @param {number} position @param {*} kind @param {*} outcome */
function turn(position, kind, outcome) {
  return {
    position,
    action: { kind, actorPosition: position },
    move: [1],
    outcome,
  };
}

async function linesOf(view) {
  const terminal = new FakeTerminal();
  await reportWinner(view, {
    terminal,
    animation: NO_ANIMATION,
    debugLog: () => {},
  });
  return terminal.lines;
}

describe("reportWinner", () => {
  test("a winner who gave the correct Final Answer did not win alone", async () => {
    const lines = await linesOf(
      wonBy2([turn(2, FinalAnswerAction, FinalAnswerOutcome.Won)]),
    );
    assert.ok(!lines.includes(LAST_PLAYER));
    assert.ok(lines.includes("Winner: player 2"));
  });
  test("a winner who only guessed is the last player left", async () => {
    const lines = await linesOf(
      wonBy2([
        turn(1, GuessAction, { skippedBy: [], shownBy: null, shownItem: null }),
        turn(2, GuessAction, { skippedBy: [], shownBy: null, shownItem: null }),
        turn(1, FinalAnswerAction, FinalAnswerOutcome.Lost),
      ]),
    );
    assert.ok(lines.includes(LAST_PLAYER));
  });
  test("a winner whose earlier turn ran out of time is the last player left", async () => {
    const lines = await linesOf(
      wonBy2([
        { position: 2, action: null, move: null, outcome: null },
        turn(1, FinalAnswerAction, FinalAnswerOutcome.Lost),
      ]),
    );
    assert.ok(lines.includes(LAST_PLAYER));
  });
});
