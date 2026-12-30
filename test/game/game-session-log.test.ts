// Cases P, I27 and I28: prototype/deliverable5/interaction4/game/game-session
// The replay log that the session writes: what is an event, and what is not.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GuessAction } from "../../src/action/guess.ts";
import {
  exportLog,
  exportSession,
  markAway,
  markPresent,
  pause,
  reclaimSeat,
  replaceWithBot,
  restoreSession,
  resume,
  sendMove,
  tick,
} from "../../src/game/game-session.ts";
import { completeGame, engineRegistry } from "../../src/game/game-settings.ts";
import { newLog } from "../../src/replay/replay-log.ts";
import { isInvalid, neverInvalid } from "../../src/shared/verdict.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { changeable, changeableRecord } from "../support/changeable.ts";
import { logOf } from "../support/example-log.ts";
import { show, skip } from "../support/player-sets.ts";
import { AlwaysLowest, shortSeed } from "../support/random-states.ts";
import {
  START,
  answer,
  guess,
  matchStays,
  play,
  start,
  timed,
  viewOf,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { Snapshot } from "../../src/game/snapshot.ts";
import type { ReplayLog } from "../../src/replay/replay-log.ts";

const eventsOf = (session: GameSession) => logOf(session).events;
const comesBack = (snapshot: Snapshot, log: ReplayLog | null) =>
  neverInvalid(restoreSession(snapshot, engineRegistry(), log));

/** P2: a whole guess, with its two responses. */
function wholeGuess(): GameSession {
  const session = start(timed);
  play(
    session,
    ["a", guess([7, 9]), 105],
    ["b", skip, 106],
    ["c", show(7), 107],
  );
  return session;
}

describe("the replay log", () => {
  test("P1 a new game has no events, and no ID of a player", () => {
    const log = exportLog(start(timed));
    assert.deepEqual(log, newLog(timed, AlwaysLowest, START));
    assert.doesNotMatch(JSON.stringify(log), /"[abc]"/);
  });

  test("P2 each accepted move is an event", () => {
    assert.deepEqual(eventsOf(wholeGuess()), [
      {
        type: "MoveSent",
        now: 105,
        player: 1,
        action: "GuessAction",
        move: [7, 9],
      },
      { type: "MoveSent", now: 106, player: 2, action: null, move: skip },
      { type: "MoveSent", now: 107, player: 3, action: null, move: show(7) },
    ]);
  });

  test("P3 a player number is not a position", () => {
    const session = start({ ...timed, chosenPositions: [2, 3, 1] });
    play(session, ["c", guess([7, 9])]);
    const [event] = eventsOf(session);
    assert.ok(event?.type === "MoveSent");
    assert.equal(event.player, 3);
  });

  test("P4 a view is not an event, but the time limit it noticed is", () => {
    const session = start(timed);
    viewOf(session, "a", 129);
    assert.deepEqual(eventsOf(session), []);
    viewOf(session, "a", 500);
    assert.deepEqual(eventsOf(session), [{ type: "TimeExpired", now: 500 }]);
  });

  test("P5 a refused move is not an event", () => {
    const session = start(timed);
    invalidReason(sendMove(session, "a", guess([7, 9]), 135));
    assert.deepEqual(eventsOf(session), [{ type: "TimeExpired", now: 135 }]);
  });

  test("P6 a time limit that ended comes before the call that noticed it", () => {
    const session = start(timed);
    neverInvalid(pause(session, 130));
    invalidReason(pause(session, 131));
    assert.deepEqual(eventsOf(session), [
      { type: "TimeExpired", now: 130 },
      { type: "Paused", now: 130 },
    ]);
  });

  test("P7 a pause and a resume", () => {
    const session = start(timed);
    neverInvalid(pause(session, 110));
    neverInvalid(resume(session, 200));
    invalidReason(resume(session, 200));
    assert.deepEqual(eventsOf(session), [
      { type: "Paused", now: 110 },
      { type: "Resumed", now: 200 },
    ]);
  });

  test("P8 the four seat calls", () => {
    const session = start(timed);
    neverInvalid(markAway(session, "b", 105));
    neverInvalid(markPresent(session, "b", 106));
    neverInvalid(replaceWithBot(session, "b", 107));
    neverInvalid(reclaimSeat(session, "b", 108));
    invalidReason(reclaimSeat(session, "b", 109));
    assert.deepEqual(eventsOf(session), [
      { type: "MarkedAway", now: 105, player: 2 },
      { type: "MarkedPresent", now: 106, player: 2 },
      { type: "ReplacedWithBot", now: 107, player: 2 },
      { type: "SeatReclaimed", now: 108, player: 2 },
    ]);
  });

  test("P9 what the bots did is not there", () => {
    const session = start({
      ...completeGame(["a"]),
      botCount: 2,
      globalSize: 10,
      timeLimits: createTimeLimits(10),
      mainActions: [GuessAction],
      mainTurnLimit: 4,
    });
    assert.equal(tick(session, 110), true);
    assert.deepEqual(eventsOf(session), [{ type: "TimeExpired", now: 110 }]);
  });

  test("P10 nor what the Engine did for a player who is away", () => {
    const session = start(timed);
    play(session, ["a", guess([5, 9])]);
    neverInvalid(markAway(session, "b", 105));
    const [sent, ...others] = eventsOf(session);
    assert.deepEqual(
      [sent?.type, others],
      ["MoveSent", [{ type: "MarkedAway", now: 105, player: 2 }]],
    );
  });

  test("P11 nor the pause when everyone is away", () => {
    const session = start(timed);
    for (const id of ["b", "c", "a"]) {
      neverInvalid(markAway(session, id, 110));
    }
    assert.equal(viewOf(session, "a", 110).isPaused, true);
    assert.deepEqual(eventsOf(session).at(-1), {
      type: "MarkedAway",
      now: 110,
      player: 1,
    });
    assert.equal(eventsOf(session).length, 3);
  });

  test("P17 the client gets a copy of the log", () => {
    const session = wholeGuess();
    const log = logOf(session);
    changeable(log.events).reverse();
    changeable(log.settings.mainActions).reverse();
    changeableRecord(log).seed = "x";
    assert.deepEqual(logOf(session), logOf(wholeGuess()));
  });

  test("P17 a move that the client changes after sending it stays as it was", () => {
    const session = start(timed);
    const items = [7, 9];
    play(session, ["a", guess(items)]);
    items.reverse();
    const [event] = eventsOf(session);
    assert.ok(event?.type === "MoveSent");
    assert.deepEqual(event.move, [7, 9]);
  });
});

describe("the log of a game that comes back", () => {
  test("P12 the game comes back paused, although nobody paused it", () => {
    const first = start(timed);
    const session = comesBack(exportSession(first, 110), exportLog(first));
    neverInvalid(resume(session, 500));
    assert.deepEqual(eventsOf(session), [
      { type: "Restored", remainingTime: 20 },
      { type: "Resumed", now: 500 },
    ]);
    assert.deepEqual(eventsOf(first), []);
  });

  test("P13 what came after the snapshot is cut off", () => {
    const first = start(timed);
    const snapshot = exportSession(first, 110);
    play(first, ["a", guess([7, 9]), 115]);
    const session = comesBack(snapshot, exportLog(first));
    assert.deepEqual(eventsOf(session), [
      { type: "Restored", remainingTime: 20 },
    ]);
  });

  test("P13 the session shares nothing with the log it came back with", () => {
    const first = wholeGuess();
    const log = logOf(first);
    const session = comesBack(exportSession(first, 107), log);
    const before = exportLog(session);
    changeable(log.settings.mainActions).reverse();
    const [event] = log.events;
    assert.ok(event);
    changeableRecord(event).type = "Resumed";
    assert.deepEqual(exportLog(session), before);
  });

  test("P14 saving can notice a time limit that has ended", () => {
    const first = start(timed);
    const session = comesBack(exportSession(first, 130), exportLog(first));
    assert.deepEqual(eventsOf(session), [
      { type: "TimeExpired", now: 130 },
      { type: "Restored", remainingTime: 30 },
    ]);
  });

  test("P15 a finished game has the same log as before", () => {
    const first = start(timed);
    play(first, ["a", answer([1, 2])]);
    const log = exportLog(first);
    const session = comesBack(exportSession(first, START), log);
    assert.deepEqual(exportLog(session), log);
  });

  test("P16 a game that comes back without its log has none", () => {
    const first = start(timed);
    const snapshot = exportSession(first, 110);
    const [without, withLog] = [null, exportLog(first)].map((log) => {
      const session = comesBack(snapshot, log);
      neverInvalid(resume(session, 500));
      const [view] = play(session, ["a", guess([7, 9]), 500]);
      return { session, view };
    });
    assert.ok(without && withLog);
    assert.deepEqual(without.view, withLog.view);
    assert.equal(exportLog(without.session), null);
    assert.equal(exportSession(without.session, 500).eventCount, null);
  });

  test("I27 a log that does not belong to the snapshot is refused", () => {
    const snapshot = exportSession(start(timed), 110);
    const otherLog = exportLog(start(timed, shortSeed(5)));
    const refused = restoreSession(snapshot, engineRegistry(), otherLog);
    assert.equal(invalidReason(refused), "this log is of another game");
    assert.equal(isInvalid(restoreSession(snapshot, engineRegistry())), false);
  });

  test("I28 no refused call is an event", () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    const refused = matchStays(session, () => [
      sendMove(session, "z", guess([7, 9]), 101),
      sendMove(session, "c", guess([7, 9]), 101),
      sendMove(session, "b", show(7), 101),
      resume(session, 101),
      reclaimSeat(session, "b", 101),
    ]);
    assert.deepEqual(refused.map(invalidReason), [
      "this player is not in the game",
      "this player does not have to act now",
      "no matching item: the response must be Skip",
      "this game is not paused",
      "this player is present",
    ]);
    assert.equal(eventsOf(session).length, 1);
  });
});
