// Cases C: prototype/deliverable5/interaction2/game/game-session
// Going on from a copy: a session has everything the game needs to go on,
// also the random state, so a copy goes on exactly like the original (D111).
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { isGameOver } from "../../src/game/game-session.ts";
import { copyOf } from "../../src/shared/copy.ts";
import {
  GAMES,
  apply,
  nextCall,
  playWithCopy,
  settings,
} from "../support/copied-games.ts";
import { shortSeed, stateOfSeed } from "../support/random-states.ts";
import { START, start } from "../support/sessions.ts";
import type { MatchState } from "../../src/match/match.ts";

describe("going on from a copy", () => {
  test("C1 the copy goes on exactly like the original", () => {
    let copiedMidGame = 0;
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const played = playWithCopy(seed, copyOf);
      const { original, copy, answers } = played;
      assert.deepEqual(answers.copy, answers.originalAfterCopy, `${seed}`);
      assert.deepEqual(copy.match, original.match, `${seed}`);
      copiedMidGame += played.copiedMidGame ? 1 : 0;
    }
    // Only the bots can end a game this soon, so most games go on after the copy.
    assert.ok(copiedMidGame > GAMES * 0.8, `${copiedMidGame} of ${GAMES}`);
  });

  test("C2 a call to the copy does not change the original", () => {
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const original = start(settings, shortSeed(seed));
      const before = copyOf(original);
      const copy = copyOf(original);
      let now = START;
      for (let step = 0; step < 20 && !isGameOver(copy); step += 1) {
        const call = nextCall(copy, step, now);
        now = call.now;
        apply(copy, call);
      }
      assert.deepEqual(original, before, `${seed}`);
    }
  });

  test("C3 another random state in the copy gives another game, most of the time", () => {
    let different = 0;
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const { original, copy } = playWithCopy(seed, (given) => {
        const made = copyOf(given);
        const randomState = stateOfSeed(seed + 1000);
        return { ...made, match: { ...made.match, randomState } };
      });
      // Without the random state itself, which differs from the start.
      const played = (match: MatchState) =>
        JSON.stringify({ ...match, randomState: null });
      different += played(copy.match) === played(original.match) ? 0 : 1;
    }
    assert.ok(different > GAMES / 2, `${different} of ${GAMES}`);
  });
});
