// Cases C: prototype/deliverable4/interaction5/game/game-session
// Going on from a copy: a session has everything the game needs to go on,
// also the random state, so a copy goes on exactly like the original (D111).
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isGameOver,
  positionOfPlayer,
  sendMove,
  viewFor,
} from "../../src/game/game-session.js";
import { completeGame } from "../../src/game/game-settings.js";
import { copyOf } from "../../src/shared/copy.js";
import { createTimeLimits } from "../../src/turn/turn.js";
import { START, answer, guess, start } from "../support/sessions.js";
import { snapshotOf } from "../support/snapshot.js";

const settings = {
  ...completeGame(["a", "b"]),
  botCount: 2,
  timeLimits: createTimeLimits(30, 10),
};
const GAMES = 150;
/** The session is copied after this many calls. */
const CALLS_BEFORE_COPY = 3;
/** Far more than a game needs: a game that never ends fails the case. */
const MOST_CALLS = 500;

/**
 * The next call of the client, chosen from what the original shows. Every
 * fourth call comes late, so the time runs out; a player of the client must
 * act at every other one: they send an allowed move, a guess of the first
 * items, or now and then a Final Answer of them.
 *
 * @returns {{ playerId: string, now: number, move?: unknown }}
 */
function nextCall(session, step, now) {
  if (step % 4 === 3) {
    return { playerId: "a", now: now + 40 };
  }
  const view = viewFor(session, "a", now);
  const [acting] = view.positionsToAct;
  const playerId = positionOfPlayer(session, "a") === acting ? "a" : "b";
  const { player } = viewFor(session, playerId, now);
  const firstItems = player.globalItemSet.slice(0, player.finalAnswerSetSize);
  const mainMove = step % 7 === 6 ? answer(firstItems) : guess(firstItems);
  return { playerId, now: now + 1, move: player.allowedMoves?.[0] ?? mainMove };
}

/** A view when the call has no move, or the answer to the move. */
function apply(session, call) {
  if (call.move === undefined) {
    return viewFor(session, call.playerId, call.now);
  }
  return sendMove(session, call.playerId, call.move, call.now);
}

/**
 * Plays the game of this seed: the calls are chosen from the original, and
 * each one is also sent to the copy. The copy is made after a few calls, or
 * at the end when the bots finish the game sooner.
 *
 * @param {number} seed
 * @param {(copy: object) => object} [changeCopy] What to change in the copy.
 */
function playWithCopy(seed, changeCopy = (copy) => copy) {
  const original = start(settings, seed);
  let copy = null;
  let now = START;
  const answers = { original: [], copy: [] };
  for (let step = 0; step < MOST_CALLS && !isGameOver(original); step += 1) {
    if (step === CALLS_BEFORE_COPY) {
      copy = changeCopy(copyOf(original));
    }
    const call = nextCall(original, step, now);
    now = call.now;
    answers.original.push(apply(original, call));
    if (copy !== null) {
      answers.copy.push(apply(copy, call));
    }
  }
  assert.ok(isGameOver(original), `the game of the seed ${seed} does not end`);
  const copiedMidGame = copy !== null;
  return {
    original,
    copy: copy ?? changeCopy(copyOf(original)),
    answers,
    copiedMidGame,
  };
}

describe("going on from a copy", () => {
  test("C1 the copy goes on exactly like the original", () => {
    let copiedMidGame = 0;
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const played = playWithCopy(seed);
      const { original, copy, answers } = played;
      const afterCopy = played.copiedMidGame
        ? answers.original.slice(CALLS_BEFORE_COPY)
        : [];
      assert.deepEqual(answers.copy, afterCopy, `${seed}`);
      assert.deepEqual(copy.match, original.match, `${seed}`);
      copiedMidGame += played.copiedMidGame ? 1 : 0;
    }
    // Only the bots can end a game this soon, so most games go on after the copy.
    assert.ok(copiedMidGame > GAMES * 0.8, `${copiedMidGame} of ${GAMES}`);
  });

  test("C2 a call to the copy does not change the original", () => {
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const original = start(settings, seed);
      const before = snapshotOf(original);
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
      const { original, copy } = playWithCopy(seed, (made) => ({
        ...made,
        match: { ...made.match, randomState: seed + 1000 },
      }));
      // Without the random state itself, which differs from the start.
      const played = (match) => JSON.stringify({ ...match, randomState: null });
      different += played(copy.match) === played(original.match) ? 0 : 1;
    }
    assert.ok(different > GAMES / 2, `${different} of ${GAMES}`);
  });
});
