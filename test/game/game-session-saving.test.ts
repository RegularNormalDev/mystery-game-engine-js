// Cases E, I13 and I15 to I17: prototype/deliverable5/interaction4/game/game-session
// Saving a game and bringing it back.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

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
} from "../../src/game/game-session.ts";
import { completeGame, engineRegistry } from "../../src/game/game-settings.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { Hidden } from "../../src/shared/hidden.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import {
  GAMES,
  nextCallWithSeats,
  playWithCopy,
} from "../support/copied-games.ts";
import { Guess1 } from "../support/games.ts";
import { Ask, Reply } from "../support/made-up-actions.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { show, skip } from "../support/player-sets.ts";
import { changeable } from "../support/changeable.ts";
import { registryWith } from "../support/registries.ts";
import {
  START,
  answer,
  ask,
  guess,
  lastTurn,
  matchStays,
  play,
  start,
  threePlayers,
  timed,
  viewOf,
  winnersIn,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import { withoutNulls } from "../support/without-nulls.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { Snapshot } from "../../src/game/snapshot.ts";
import type { ReplayLog } from "../../src/replay/replay-log.ts";

const comesBack = (
  snapshot: Snapshot,
  registry = engineRegistry(),
  log: ReplayLog | null = null,
): GameSession => neverInvalid(restoreSession(snapshot, registry, log));
/** An action of a client: its move is null, and so is each response to it. */
const Nod = {
  ...Ask,
  name: "Nod",
  acceptMainMove: () => null,
  requires: {
    ...Reply,
    name: "NodBack",
    allowedMoves: () => [null],
    acceptChainedMove: () => null,
    endsSubTurn: () => false,
  },
};
/** The snapshot, written down as text and read again. */
const writtenDown = (snapshot: Snapshot): Snapshot =>
  JSON.parse(JSON.stringify(snapshot));

/**
 * A session like this one, from its snapshot. It goes on at once, unless the
 * given one is paused too.
 */
function savedAndRestored(given: GameSession, now: number): GameSession {
  const snapshot = writtenDown(exportSession(given, now));
  const session = comesBack(snapshot);
  assertSavedAgain(snapshot, exportLog(given), now);
  if (session.isPaused && !given.isPaused) {
    neverInvalid(resume(session, now));
  }
  return session;
}

/**
 * E10: a game that comes back with its log and is saved again gives the same
 * snapshot, with one more event, because an unfinished one comes back paused.
 */
function assertSavedAgain(
  snapshot: Snapshot,
  log: ReplayLog | null,
  now: number,
): void {
  const session = comesBack(snapshot, engineRegistry(), log);
  const events = (snapshot.eventCount ?? 0) + (session.isPaused ? 1 : 0);
  assert.deepEqual(exportSession(session, now), {
    ...snapshot,
    eventCount: events,
  });
}

/** The answers and the matches at the end are the same, in every game. */
function assertGoOnLikeOriginals(
  playGame: (seed: number) => ReturnType<typeof playWithCopy>,
): void {
  for (let seed = 1; seed <= GAMES; seed += 1) {
    const { original, copy, answers } = playGame(seed);
    assert.deepEqual(answers.copy, answers.originalAfterCopy, `${seed}`);
    assert.deepEqual(copy.match, original.match, `${seed}`);
  }
}

/** M3: `a` won. */
function wonGame(): GameSession {
  const session = start(timed);
  play(session, ["a", answer([1, 2])]);
  return session;
}

describe("saving a game and bringing it back", () => {
  test("E1 it comes back paused, and goes on from the remaining time", () => {
    const first = start(timed);
    const session = comesBack(exportSession(first, 110));
    const paused = viewOf(session, "a", 110);
    assert.deepEqual([paused.isPaused, paused.remainingTime], [true, 20]);
    assert.deepEqual(session.partition, first.partition);
    assert.deepEqual(session.seats, first.seats);
    assert.deepEqual(resume(session, 500), { status: "Valid" });
    const view = viewOf(session, "a", 500);
    assert.deepEqual([view.positionsToAct, view.timeEndsAt], [[1], 520]);
  });

  test("E2 saving does not pause the first session", () => {
    const first = start(timed);
    comesBack(exportSession(first, 110));
    const view = viewOf(first, "a", 129);
    assert.equal(view.isPaused, false);
    assert.deepEqual([view.positionsToAct, view.timeEndsAt], [[1], 130]);
  });

  test("E3 a paused game gives the same snapshot at any time", () => {
    const paused = start(timed);
    pause(paused, 110);
    const running = exportSession(start(timed), 110);
    assert.equal(running.remainingTime, 20);
    assert.equal(running.eventCount, 0);
    // The pause is an event.
    const later = exportSession(paused, 1000);
    assert.deepEqual(later, { ...running, eventCount: 1 });
  });

  test("E4 a time that has ended is applied before saving", () => {
    const snapshot = exportSession(start(timed), 130);
    assert.equal(snapshot.match.playedTurns[0]?.outcome, "OutOfTime");
    assert.equal(snapshot.match.currentPosition, 2);
    assert.equal(snapshot.remainingTime, 30);
  });

  test("E5 a finished game comes back finished", () => {
    const snapshot = exportSession(wonGame(), START);
    assert.equal(snapshot.remainingTime, null);
    const session = comesBack(snapshot);
    for (const id of ["a", "b", "c"]) {
      const view = viewOf(session, id);
      assert.deepEqual([view.isGameOver, view.isPaused], [true, false]);
      assert.deepEqual(view.player.finalAnswerSet, [1, 2]);
    }
  });

  test("E6 so does one that ended with no Winner", () => {
    const first = start(Guess1);
    play(first, ["a", guess([1])]);
    const view = viewOf(comesBack(exportSession(first, START)), "a");
    assert.deepEqual([view.isGameOver, view.isPaused], [true, false]);
    assert.deepEqual(winnersIn(view), []);
    assert.notEqual(view.partition, Hidden);
  });

  test("E7 an open sub turn comes back too", () => {
    const first = start(timed);
    play(first, ["a", guess([7, 9])]);
    const snapshot = exportSession(first, 104);
    assert.equal(snapshot.remainingTime, 6);
    const session = comesBack(snapshot);
    resume(session, 500);
    const [skipped, shown] = play(
      session,
      ["b", skip, 500],
      ["c", show(7), 500],
    );
    assert.deepEqual(skipped.positionsToAct, [3]);
    assert.equal(guessOutcomeOf(lastTurn(shown)).shownItem, 7);
    assert.deepEqual(shown.positionsToAct, [2]);
  });

  const withAsk = {
    ...threePlayers,
    mainActions: [...threePlayers.mainActions, Ask],
  };

  test("E8 an action of the client comes back too", () => {
    const first = start(withAsk);
    play(first, ["a", ask]);
    const session = comesBack(exportSession(first, START), registryWith(Ask));
    resume(session, START);
    const [, view] = play(session, ["b", "a"], ["c", "b"]);
    assert.deepEqual(lastTurn(view).outcome, ["a", "b"]);
  });

  test("E9 and E10 a game that comes back goes on exactly like the original", () => {
    assertGoOnLikeOriginals((seed) => playWithCopy(seed, savedAndRestored));
  });

  test("E12 the seats come back with their states, and their players", () => {
    const first = start(timed);
    neverInvalid(markAway(first, "b", START));
    neverInvalid(replaceWithBot(first, "c", START));
    const session = comesBack(writtenDown(exportSession(first, 110)));
    const { seatStates } = viewOf(session, "a", 110);
    assert.deepEqual(
      seatStates.map(({ state }) => state),
      ["Present", "Away", "Bot"],
    );
    assert.deepEqual(reclaimSeat(session, "c", 200), { status: "Valid" });
    assert.deepEqual(resume(session, 500), { status: "Valid" });
    const view = viewOf(session, "c", 500);
    assert.equal(view.seatStates[2]?.state, "Present");
    assert.deepEqual([view.positionsToAct, view.timeEndsAt], [[1], 520]);
  });

  test("E13 a game that waits for everyone comes back waiting", () => {
    const first = start(timed);
    for (const id of ["b", "c", "a"]) {
      neverInvalid(markAway(first, id, 110));
    }
    const session = comesBack(exportSession(first, 110));
    assert.equal(viewOf(session, "a", 110).isPaused, true);
    assert.equal(invalidReason(resume(session, 200)), "every player is away");
    neverInvalid(markPresent(session, "a", 200));
    assert.deepEqual(resume(session, 200), { status: "Valid" });
  });

  test("E14 the same as E9 with seat calls, pauses and resumes", () => {
    const settings = {
      ...completeGame(["a", "b", "c"]),
      botCount: 1,
      timeLimits: createTimeLimits(30, 10),
    };
    assertGoOnLikeOriginals((seed) =>
      playWithCopy(seed, savedAndRestored, {
        settings,
        nextCall: nextCallWithSeats(seed),
      }),
    );
  });

  test("E11 two sessions from one snapshot share nothing", () => {
    const snapshot = exportSession(start(timed), 110);
    const before = copyOf(snapshot);
    const [played, other] = [comesBack(snapshot), comesBack(snapshot)];
    const otherBefore = copyOf(other);
    resume(played, 110);
    play(played, ["a", guess([7, 9]), 110], ["b", skip, 110]);
    assert.deepEqual(other, otherBefore);
    assert.deepEqual(snapshot, before);
    // No move changes a list, so this shows that the lists are not shared.
    changeable(played.partition.globalItemSet).reverse();
    changeable(played.seats).reverse();
    assert.deepEqual(other, otherBefore);
    assert.deepEqual(snapshot, before);
  });

  test("a field that is left out is null, in the snapshot and in the log", () => {
    const withBot = { ...completeGame(["a", "b"]), botCount: 1 };
    const guessed = start(timed);
    play(guessed, ["a", guess([7, 9]), 105]);
    const lost = start(timed);
    viewOf(lost, "a", 130);
    const mainActions = [...threePlayers.mainActions, Nod];
    const nodded = start({ ...threePlayers, mainActions });
    play(nodded, ["a", { kind: Nod, move: null }], ["b", null]);
    const registry = registryWith(Nod);
    const restoredBefore = start();
    pause(restoredBefore, START);
    const again = comesBack(
      exportSession(restoredBefore, START),
      registry,
      exportLog(restoredBefore),
    );
    for (const session of [start(withBot), guessed, lost, nodded, again]) {
      const snapshot = exportSession(session, 130);
      const log = exportLog(session);
      assert.deepEqual(
        comesBack(withoutNulls(snapshot), registry, withoutNulls(log)),
        comesBack(snapshot, registry, log),
      );
    }
  });

  test("a guess that everyone skipped looks the same when nulls are left out", () => {
    const session = start();
    play(session, ["a", guess([9, 10])], ["b", skip], ["c", skip]);
    const snapshot = exportSession(session, START);
    const [full, short] = [snapshot, withoutNulls(snapshot)].map((given) =>
      ["a", "b", "c"].map((id) => viewOf(comesBack(given), id)),
    );
    assert.deepEqual(short, full);
  });

  describe("invalid input", () => {
    const refusal = (snapshot: Snapshot): string =>
      invalidReason(restoreSession(snapshot, engineRegistry()));
    const doesNotFit = "the remaining time does not fit the time limit";

    test("I13 a finished game that came back can be neither paused nor resumed", () => {
      const session = comesBack(exportSession(wonGame(), START));
      for (const call of [pause, resume]) {
        const answered = matchStays(session, () => call(session, START));
        assert.equal(invalidReason(answered), "this game is over");
      }
    });

    test("I15 a remaining time that is not a number", () => {
      const snapshot = exportSession(start(timed), 110);
      for (const remainingTime of ["5", true, NaN]) {
        // @ts-expect-error -- a snapshot comes from outside, so it can be damaged
        assert.equal(refusal({ ...snapshot, remainingTime }), doesNotFit);
      }
    });

    test("a snapshot with no number of events cannot go on with a log", () => {
      const session = start(timed);
      const { eventCount, ...others } = exportSession(session, 110);
      assert.equal(eventCount, 0);
      const refused = restoreSession(
        // @ts-expect-error -- another program can leave out what is null
        others,
        engineRegistry(),
        exportLog(session),
      );
      const reason = "this snapshot is of a game with no log";
      assert.equal(invalidReason(refused), reason);
    });

    test("I15 a remaining time that is not from 0 to the time limit", () => {
      const snapshot = exportSession(start(timed), 110);
      for (const remainingTime of [0, -5, 31, null]) {
        const reason = refusal({ ...snapshot, remainingTime });
        assert.equal(reason, doesNotFit, `${remainingTime}`);
      }
    });

    test("I16 a remaining time when no time can run", () => {
      for (const session of [wonGame(), start()]) {
        const snapshot = exportSession(session, START);
        assert.equal(refusal({ ...snapshot, remainingTime: 5 }), doesNotFit);
      }
    });

    test("I17 a snapshot that cannot be used", () => {
      const snapshot = exportSession(start(timed), 110);
      assert.equal(
        refusal({ ...snapshot, version: 1 }),
        "this snapshot has another version",
      );
      const asked = start(withAsk);
      play(asked, ["a", ask]);
      assert.equal(
        refusal(exportSession(asked, START)),
        "the main action Ask is not in the registry",
      );
    });
  });
});
