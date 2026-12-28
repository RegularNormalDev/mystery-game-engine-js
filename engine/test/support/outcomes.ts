// Reading the finished turns of a match in a test. The match does not know what
// an outcome is, so a case first checks which action gave it.
import assert from "node:assert/strict";

import { GuessAction } from "../../src/action/guess.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import type { GuessOutcome } from "../../src/action/guess.ts";
import type { PlayedTurn } from "../../src/match/match.js";

/** The last finished turn; the test fails when there is none. */
export function lastTurnIn(turns: readonly PlayedTurn[]): PlayedTurn {
  return entryAt(turns, turns.length - 1);
}

/** What a guess got back; the test fails when the turn was not a guess. */
export function guessOutcomeOf(turn: PlayedTurn): GuessOutcome {
  assert.equal(turn.action?.kind, GuessAction);
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- GuessAction gives only this outcome
  return turn.outcome as GuessOutcome;
}
