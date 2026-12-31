// Cases R and I: prototype/deliverable5/interaction4/replay/replay
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  exportLog,
  exportSession,
  markAway,
  pause,
  restoreSession,
  resume,
} from "../../src/game/game-session.ts";
import { isGameOver } from "../../src/game/session-view.ts";
import { completeGame, engineRegistry } from "../../src/game/game-settings.ts";
import { replay, sessionAfterEvent } from "../../src/replay/replay.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import {
  CALLS_BEFORE_COPY,
  GAMES,
  MOST_CALLS,
  nextCallWithSeats,
} from "../support/copied-games.ts";
import { Example, logOf, playedExample } from "../support/example-log.ts";
import { Ask } from "../support/made-up-actions.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { skip } from "../support/player-sets.ts";
import { shortSeed } from "../support/random-states.ts";
import { registryWith } from "../support/registries.ts";
import {
  START,
  answer,
  ask,
  guess,
  lastTurn,
  play,
  start,
  statusesIn,
  threePlayers,
  timed,
  viewOf,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import { withoutNulls } from "../support/without-nulls.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { SessionView } from "../../src/game/session-view.ts";
import type { ReplayEvent, ReplayLog } from "../../src/replay/replay-log.ts";

const registry = engineRegistry();
const replayed = (
  log: ReplayLog,
  eventCount: number | null = null,
  from = registry,
): GameSession => neverInvalid(replay(log, from, eventCount));

/** A session as its replay gives it: with player numbers instead of IDs. */
function withNumbers(session: GameSession): GameSession {
  const { playerIds } = session.settings;
  const numberOf = (id: string | number | null) =>
    id === null ? null : playerIds.indexOf(id) + 1;
  return {
    ...session,
    settings: {
      ...session.settings,
      playerIds: playerIds.map((_, index) => index + 1),
    },
    seats: session.seats.map((seat) => ({
      ...seat,
      playerId: numberOf(seat.playerId),
    })),
  };
}

/** Saved and brought back with its log. It comes back paused. */
const savedWithLog = (session: GameSession, now: number): GameSession =>
  neverInvalid(
    restoreSession(exportSession(session, now), registry, exportLog(session)),
  );

describe("the example, step by step", () => {
  /** What player 1 sees after these events, at the time of the last one. */
  const seenAfter = (eventCount: number, now: number): SessionView =>
    viewOf(replayed(Example, eventCount), 1, now);
  const waitsFor = ({ positionsToAct, timeEndsAt }: SessionView) => [
    positionsToAct,
    timeEndsAt,
  ];

  test("R1 before the first event", () => {
    const view = seenAfter(0, 100);
    assert.deepEqual(waitsFor(view), [[1], 130]);
    assert.deepEqual(view.player.playedTurns, []);
  });

  test("R2 position 1 guessed", () => {
    const view = seenAfter(1, 110);
    assert.deepEqual(view.player.subTurn?.mainMove, [1]);
    assert.deepEqual(waitsFor(view), [[2], 120]);
  });

  test("R3 the Engine responded for position 2", () => {
    const view = seenAfter(2, 120);
    const outcome = guessOutcomeOf(lastTurn(view));
    assert.deepEqual([outcome.shownBy, outcome.shownItem], [2, 1]);
    assert.deepEqual(waitsFor(view), [[2], 150]);
  });

  test("R4 the game is paused", () => {
    const view = seenAfter(3, 125);
    assert.deepEqual([view.isPaused, view.remainingTime], [true, 25]);
  });

  test("R5 the game goes on", () => {
    const view = seenAfter(4, 200);
    assert.equal(view.isPaused, false);
    assert.deepEqual(waitsFor(view), [[2], 225]);
  });

  test("R6 position 2 wins, also when no number is given", () => {
    const all = neverInvalid(replay(Example, registry));
    for (const view of [seenAfter(5, 210), viewOf(all, 1, 210)]) {
      assert.deepEqual(lastTurn(view).move, [2]);
      assert.deepEqual(statusesIn(view), ["Active", "Winner"]);
      assert.equal(view.isGameOver, true);
    }
  });

  test("R13 a player sees only their own view", () => {
    const view = seenAfter(2, 120);
    assert.equal(view.player.position, 2);
    assert.deepEqual(view.player.playerSet, [1]);
  });

  test("the replay of the example is like the real game after each event", () => {
    for (let count = 0; count <= Example.events.length; count += 1) {
      assert.deepEqual(
        replayed(Example, count),
        withNumbers(playedExample(count)),
        `${count}`,
      );
    }
  });
});

const recordedSettings = {
  ...completeGame(["a", "b", "c"]),
  botCount: 1,
  timeLimits: createTimeLimits(30, 10),
};
/** What every player saw after a call, and how many events the log had then. */
type Moment = {
  readonly eventCount: number;
  readonly now: number;
  readonly views: readonly SessionView[];
};

/** A whole game of random calls, which is saved and comes back in the middle. */
function recordedGame(seed: number) {
  let session = start(recordedSettings, shortSeed(seed));
  const nextCall = nextCallWithSeats(seed);
  const moments: Moment[] = [];
  let now = START;
  for (let step = 0; step < MOST_CALLS && !isGameOver(session); step += 1) {
    if (step === CALLS_BEFORE_COPY) {
      session = savedWithLog(session, now);
      resume(session, now);
    }
    const call = nextCall(session, step, now);
    now = call.now;
    call.send(session);
    moments.push(momentOf(session, now));
  }
  assert.ok(isGameOver(session), `the game of the seed ${seed} does not end`);
  return { session, moments };
}

function momentOf(session: GameSession, now: number): Moment {
  const { playerIds } = session.settings;
  const views = playerIds.map((id) => viewOf(session, id, now));
  return { eventCount: logOf(session).events.length, now, views };
}

describe("any game", () => {
  test("R7 and R8 the replay is like the original, at every moment", () => {
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const { session, moments } = recordedGame(seed);
      const log: ReplayLog = JSON.parse(JSON.stringify(exportLog(session)));
      const all = replayed(log);
      assert.deepEqual(all, withNumbers(session), `${seed}`);
      assert.deepEqual(exportLog(all), log, `${seed}`);
      // R8. Calls that added no event have the replay of the one before.
      let shown = replayed(log, 0);
      for (const { eventCount, now, views } of moments) {
        if (logOf(shown).events.length !== eventCount) {
          shown = replayed(log, eventCount);
        }
        const seen = [1, 2, 3].map((player) => viewOf(shown, player, now));
        assert.deepEqual(seen, views, `${seed}, ${eventCount} events`);
      }
    }
  });

  test("a field that the log leaves out is null", () => {
    const session = start();
    play(session, ["a", guess([7, 9])], ["b", skip]);
    const log = logOf(savedWithLog(session, START));
    assert.deepEqual(replayed(withoutNulls(log)), replayed(log));
    const last = log.events.length - 1;
    for (const index of [1, last]) {
      const [event] = log.events.slice(index);
      assert.ok(event);
      const [one, other] = [event, withoutNulls(event)].map((given) =>
        sessionAfterEvent(replayed(log, index), given, registry),
      );
      assert.deepEqual(other, one);
    }
  });

  test("R9 two replays share nothing, neither with each other nor with the log", () => {
    const before = copyOf(Example);
    const [one, other] = [replayed(Example, 4), replayed(Example, 4)];
    assert.deepEqual(one, other);
    const otherBefore = copyOf(other);
    play(one, [1, answer([3]), 210]);
    assert.deepEqual(other, otherBefore);
    assert.deepEqual(Example, before);
  });

  test("R10 an action of a client works like any other", () => {
    const mainActions = [...threePlayers.mainActions, Ask];
    const session = start({ ...threePlayers, mainActions });
    play(session, ["a", ask], ["b", "a"], ["c", "b"]);
    const again = replayed(logOf(session), null, registryWith(Ask));
    assert.deepEqual(again, withNumbers(session));
    assert.deepEqual(lastTurn(viewOf(again, 1)).outcome, ["a", "b"]);
  });

  test("R11 the pause when everyone is away follows from the log", () => {
    const session = start(timed);
    for (const id of ["b", "c", "a"]) {
      neverInvalid(markAway(session, id, 110));
    }
    const again = replayed(logOf(session));
    assert.equal(again.isPaused, true);
    assert.deepEqual(again, withNumbers(session));
  });

  test("R12 a game that came back is paused in its replay too", () => {
    const paused = start(timed);
    neverInvalid(pause(paused, 110));
    for (const session of [paused, start(timed)]) {
      const again = replayed(logOf(savedWithLog(session, 110)));
      assert.deepEqual([again.isPaused, again.remainingTime], [true, 20]);
    }
  });
});

describe("invalid input", () => {
  const reasonOf = (log: ReplayLog, eventCount: number | null = null) =>
    invalidReason(replay(log, registry, eventCount));
  /** The example, with this instead of its event with this number. */
  const withEvent = (number: number, ...events: readonly ReplayEvent[]) => ({
    ...Example,
    events: Example.events.toSpliced(number - 1, 1, ...events),
  });

  test("I1 a log that validateLog refuses", () => {
    const reason = reasonOf({ ...Example, version: 2 });
    assert.equal(reason, "this log has another version");
  });

  test("I2 an event that the log does not have", () => {
    for (const eventCount of [-1, 1.5, 6]) {
      const reason = reasonOf(Example, eventCount);
      assert.equal(reason, "the log has no such event", `${eventCount}`);
    }
  });

  test("I3 a move from a player who does not have to act", () => {
    const [first] = Example.events;
    assert.ok(first?.type === "MoveSent");
    assert.equal(
      reasonOf(withEvent(1, { ...first, player: 1 })),
      "event 1 cannot be replayed: this player does not have to act now",
    );
  });

  test("I4 a time limit that had not ended", () => {
    assert.equal(
      reasonOf(withEvent(2, { type: "TimeExpired", now: 115 })),
      "event 2 cannot be replayed: no time limit had ended",
    );
  });

  test("I5 an event that is left out", () => {
    assert.equal(
      reasonOf(withEvent(3)),
      "event 3 cannot be replayed: this game is not paused",
    );
  });

  test("I6 an event that is not known", () => {
    // The second one is a name that every object of the language has.
    for (const type of ["Danced", "toString"]) {
      // @ts-expect-error -- a log comes from outside, so its events can be anything
      const log = withEvent(1, { type, now: 110, player: 1 });
      assert.equal(
        reasonOf(log),
        "event 1 cannot be replayed: this event is not known",
      );
    }
  });

  test("I7 a seed or settings that no game can start with", () => {
    const seed = shortSeed(5).slice(1);
    const settings = { ...Example.settings, botCount: -1 };
    assert.equal(
      reasonOf({ ...Example, seed }),
      "the seed must be a text of 64 characters, each one from 0 to 9 or from a to f",
    );
    assert.equal(
      reasonOf({ ...Example, settings }),
      "the number of bots must be 0 or more",
    );
  });

  test("a damaged Restored event says why it is refused", () => {
    const log = withEvent(3, { type: "Restored", remainingTime: 31 });
    assert.equal(
      reasonOf(log),
      "event 3 cannot be replayed: the remaining time does not fit the time limit",
    );
  });
});
