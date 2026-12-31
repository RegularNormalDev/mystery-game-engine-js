// Cases K, R and I10 to I14: prototype/deliverable5/interaction4/game/game-session
// The time without a player who asks: tick, pause and resume.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GuessAction } from "../../src/action/guess.ts";
import { pause, resume, sendMove, tick } from "../../src/game/game-session.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { Guess1 } from "../support/games.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { skip } from "../support/player-sets.ts";
import { shortSeed } from "../support/random-states.ts";
import {
  START,
  answer,
  guess,
  lastTurn,
  matchStays,
  play,
  start,
  threePlayers,
  timed,
  viewOf,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { SessionView } from "../../src/game/session-view.ts";

const Accepted = { status: "Valid" };
const LATE = 1000000;

/** Who must act, and until when. */
const waitsFor = ({ positionsToAct, timeEndsAt }: SessionView) => [
  positionsToAct,
  timeEndsAt,
];

/** R1: a new session, paused at 110. */
function pausedAt110(settings = timed): GameSession {
  const session = start(settings);
  assert.deepEqual(pause(session, 110), Accepted);
  return session;
}

/** M3: the game is over, because `a` won. */
function wonGame(): GameSession {
  const session = start(timed);
  play(session, ["a", answer([1, 2])]);
  return session;
}

describe("tick", () => {
  test("K1 nothing changes while the time is running", () => {
    const session = start(timed);
    assert.equal(
      matchStays(session, () => tick(session, 129)),
      false,
    );
  });

  test("K2 it applies a time limit that has ended, once", () => {
    const session = start(timed);
    assert.deepEqual([tick(session, 130), tick(session, 130)], [true, false]);
    const view = viewOf(session, "a", 130);
    assert.equal(lastTurn(view).outcome, "OutOfTime");
    assert.deepEqual(waitsFor(view), [[2], 160]);
  });

  test("K3 a late call applies one time limit at most", () => {
    const session = start(timed);
    assert.equal(tick(session, 500), true);
    const view = viewOf(session, "a", 500);
    assert.equal(view.player.playedTurns.length, 1);
    assert.deepEqual(waitsFor(view), [[2], 530]);
  });

  test("K4 the Engine responds for a player whose time ran out", () => {
    const session = start(timed);
    play(session, ["a", guess([5, 9])]);
    assert.equal(tick(session, 110), true);
    const outcome = guessOutcomeOf(lastTurn(viewOf(session, "a", 110)));
    assert.deepEqual([outcome.shownBy, outcome.shownItem], [2, 5]);
  });

  test("K5 the bots play in the same call", () => {
    const settings = {
      ...completeGame(["a"]),
      botCount: 2,
      globalSize: 10,
      timeLimits: createTimeLimits(10),
      mainActions: [GuessAction],
      mainTurnLimit: 4,
    };
    const session = start(settings);
    assert.equal(tick(session, 110), true);
    const view = viewOf(session, "a", 110);
    assert.deepEqual(view, viewOf(start(settings), "a", 110));
    assert.deepEqual(view.player.subTurn?.mainMove, [1, 2]);
    assert.deepEqual(waitsFor(view), [[1], 120]);
  });

  test("K6 nothing changes when no time is running", () => {
    for (const session of [start(), wonGame(), pausedAt110()]) {
      assert.equal(
        matchStays(session, () => tick(session, LATE)),
        false,
      );
    }
  });
});

describe("pause and resume", () => {
  test("R1 a pause keeps the remaining time", () => {
    const view = viewOf(pausedAt110(), "a", 1000);
    assert.equal(view.isPaused, true);
    assert.equal(view.remainingTime, 20);
    assert.deepEqual(waitsFor(view), [[1], null]);
  });

  test("R2 and R3 the time goes on from what was left", () => {
    const session = pausedAt110();
    assert.deepEqual(resume(session, 1000), Accepted);
    const view = viewOf(session, "a", 1019);
    assert.deepEqual([view.isPaused, view.remainingTime], [false, null]);
    assert.deepEqual(waitsFor(view), [[1], 1020]);
    // R3
    const late = viewOf(session, "a", 1020);
    assert.equal(lastTurn(late).position, 1);
    assert.equal(lastTurn(late).outcome, "OutOfTime");
    assert.deepEqual(waitsFor(late), [[2], 1050]);
  });

  test("R4 and R5 only the time of the response was running", () => {
    const session = start(timed);
    play(session, ["a", guess([7, 9]), 125]);
    pause(session, 129);
    resume(session, 200);
    assert.deepEqual(waitsFor(viewOf(session, "a", 200)), [[2], 206]);
    // R5
    const [view] = play(session, ["b", skip, 201]);
    assert.deepEqual(waitsFor(view), [[3], 211]);
  });

  test("R6 more pauses never give more time", () => {
    const session = pausedAt110();
    resume(session, 200);
    pause(session, 205);
    resume(session, 300);
    assert.deepEqual(waitsFor(viewOf(session, "a", 300)), [[1], 315]);
  });

  test("R7 a time that has ended is applied before the pause", () => {
    const session = start(timed);
    assert.deepEqual(pause(session, 130), Accepted);
    const view = viewOf(session, "a", 130);
    assert.equal(lastTurn(view).outcome, "OutOfTime");
    assert.deepEqual(waitsFor(view), [[2], null]);
    assert.equal(view.remainingTime, 30);
  });

  test("R8 a clock that goes back gives nobody more time", () => {
    const session = start(timed);
    assert.deepEqual(pause(session, 95), Accepted);
    assert.equal(viewOf(session, "a", 95).remainingTime, 30);
  });

  test("R9 a game with no time limit can be paused too", () => {
    const session = pausedAt110(threePlayers);
    const paused = viewOf(session, "a", 110);
    assert.deepEqual([paused.isPaused, paused.remainingTime], [true, null]);
    assert.deepEqual(resume(session, 1000), Accepted);
    const view = viewOf(session, "a", LATE);
    assert.equal(view.isPaused, false);
    assert.deepEqual(waitsFor(view), [[1], null]);
  });

  test("R10 whoever must respond still sees what to respond to", () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    pause(session, START);
    const view = viewOf(session, "b");
    assert.deepEqual(view.player.subTurn?.mainMove, [7, 9]);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.deepEqual(view.player.allowedMoves, [skip]);
  });

  test("R11 a move during the pause uses up nothing", () => {
    const settings = { ...completeGame(["a"]), globalSize: 10, botCount: 2 };
    const seed = shortSeed(5);
    const [plain, paused] = [start(settings, seed), start(settings, seed)];
    pause(paused, START);
    const refused = sendMove(paused, "a", guess([1, 2]), START);
    assert.equal(invalidReason(refused), "this game is paused");
    resume(paused, START);
    const [plainView] = play(plain, ["a", guess([1, 2])]);
    const [pausedView] = play(paused, ["a", guess([1, 2])]);
    assert.deepEqual(pausedView, plainView);
  });
});

describe("invalid input", () => {
  /** The reason of a call that is refused, and changes nothing in the match. */
  const refusal = (session: GameSession, call: () => unknown): string =>
    invalidReason(matchStays(session, call));

  test("I10 no move is accepted while the game is paused", () => {
    const session = pausedAt110();
    const reasons = [
      ["a", guess([7, 9])] as const,
      ["a", guess([])] as const,
      ["z", guess([7, 9])] as const,
    ].map(([id, move]) =>
      refusal(session, () => sendMove(session, id, move, 120)),
    );
    assert.deepEqual(reasons, [
      "this game is paused",
      "this game is paused",
      "this player is not in the game",
    ]);
  });

  test("I11 a paused game cannot be paused again", () => {
    const session = pausedAt110();
    const reason = refusal(session, () => pause(session, 120));
    assert.equal(reason, "this game is already paused");
    assert.equal(viewOf(session, "a", 120).remainingTime, 20);
  });

  test("I12 a running game cannot be resumed", () => {
    const session = start(timed);
    const reason = refusal(session, () => resume(session, 110));
    assert.equal(reason, "this game is not paused");
    assert.equal(viewOf(session, "a", 110).timeEndsAt, 130);
  });

  test("I13 a game that is over can be neither paused nor resumed", () => {
    const session = wonGame();
    for (const call of [pause, resume]) {
      const reason = refusal(session, () => call(session, START));
      assert.equal(reason, "this game is over");
    }
  });

  test("I14 the time that had ended was the one of the only main turn", () => {
    const session = start({ ...Guess1, timeLimits: createTimeLimits(10) });
    assert.equal(invalidReason(pause(session, 110)), "this game is over");
  });
});
