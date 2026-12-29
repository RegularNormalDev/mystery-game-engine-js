import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FinalAnswerAction,
  FinalAnswerOutcome,
  GuessAction,
  PlayerStatus,
} from "mystery-game-engine";

import { reportWinner } from "../../../../src/shared/game/session-game.ts";
import { NO_ANIMATION } from "../../../../src/shared/view/animation.ts";
import { FakeTerminal } from "../../../support/fake-terminal.ts";
import type { MainActionKind, PlayedTurn } from "mystery-game-engine";

const LAST_PLAYER =
  "Player 2 is the last player left and wins without answering.";

/** The last view of a 2-player game won by position 2, after these turns. */
function wonBy2(playedTurns: readonly PlayedTurn[]) {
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

function turn(
  position: number,
  kind: MainActionKind,
  outcome: unknown,
): PlayedTurn {
  return {
    position,
    action: { kind, actorPosition: position },
    move: [1],
    outcome,
  };
}

async function linesOf(view: Parameters<typeof reportWinner>[0]) {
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
