// Cases W, V and I: prototype/deliverable5/interaction4/replay/replay-log
// What the session writes, and when, is in game-session-log.test.ts.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { exportSession } from "../../src/game/game-session.ts";
import { completeGame, engineRegistry } from "../../src/game/game-settings.ts";
import {
  logUpTo,
  logWithEvent,
  moveEvent,
  newLog,
  playerNumberOf,
  validateLog,
  validateLogFor,
} from "../../src/replay/replay-log.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { Example, logOf, playedExample } from "../support/example-log.ts";
import { Ask } from "../support/made-up-actions.ts";
import { show } from "../support/player-sets.ts";
import { AlwaysLowest, shortSeed } from "../support/random-states.ts";
import { guess, play, start, threePlayers } from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { ReplayEvent, ReplayLog } from "../../src/replay/replay-log.ts";

const registry = engineRegistry();
const settings = completeGame(["a", "b", "c"]);
const Paused: ReplayEvent = { type: "Paused", now: 300 };

/** The example with only its first events. */
const exampleWith = (eventCount: number): ReplayLog => ({
  ...Example,
  events: Example.events.slice(0, eventCount),
});

describe("writing a log", () => {
  test("W1 a new log has names and player numbers, and no events", () => {
    const log = newLog(settings, shortSeed(5), 100);
    assert.deepEqual(log, {
      version: 1,
      seed: shortSeed(5),
      settings: {
        ...settings,
        playerIds: [1, 2, 3],
        mainActions: ["GuessAction", "FinalAnswerAction"],
        turnType: "SequentialMainTurn",
      },
      startedAt: 100,
      events: [],
    });
  });

  test("W2 a player number is the place of the ID in the settings", () => {
    const numbers = [completeGame(["x", "y"]), completeGame(["y", "x"])].map(
      (given) => playerNumberOf(given, "x"),
    );
    assert.deepEqual(numbers, [1, 2]);
  });

  test("W3 a main move has the name of its action", () => {
    const { match } = start();
    assert.deepEqual(moveEvent(2, match, guess([7, 9]), 105), {
      type: "MoveSent",
      now: 105,
      player: 2,
      action: "GuessAction",
      move: [7, 9],
    });
  });

  test("W4 a move in a sub turn has no action", () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    assert.deepEqual(moveEvent(3, session.match, show(7), 106), {
      type: "MoveSent",
      now: 106,
      player: 3,
      action: null,
      move: show(7),
    });
  });

  test("W5 a new event is the last one, in a new log", () => {
    const log = exampleWith(2);
    const before = copyOf(log);
    const after = logWithEvent(log, Paused);
    assert.deepEqual(after?.events, [...before.events, Paused]);
    assert.deepEqual(log, before);
  });

  test("W6 a game with no log does not start a new one", () => {
    assert.equal(logWithEvent(null, Paused), null);
  });

  test("W7 the log as it was after some events", () => {
    assert.deepEqual(logUpTo(Example, 3), exampleWith(3));
    assert.deepEqual(logUpTo(Example, 0)?.events, []);
    assert.equal(logUpTo(null, 3), null);
  });

  test("W8 the example of the prototype, written down and read again", () => {
    const log = logOf(playedExample());
    assert.deepEqual(log, Example);
    assert.deepEqual(JSON.parse(JSON.stringify(log)), Example);
  });
});

/** A snapshot of the example game after its first 3 events. */
const snapshotAfter3 = () => exportSession(playedExample(3), 125);

describe("valid logs", () => {
  const Valid = { status: "Valid" };

  test("V1 the example, and a log with no events", () => {
    for (const log of [Example, newLog(settings, shortSeed(5), 100)]) {
      assert.deepEqual(validateLog(log, registry), Valid);
    }
  });

  test("V2 the log of a snapshot can be newer", () => {
    for (const eventCount of [3, 5]) {
      const log = exampleWith(eventCount);
      const verdict = validateLogFor(snapshotAfter3(), log, registry);
      assert.deepEqual(verdict, Valid, `${eventCount} events`);
    }
  });

  test("V3 the same with a fixed random state as the seed", () => {
    const { match, ...others } = snapshotAfter3();
    const snapshot = {
      ...others,
      match: { ...match, randomState: AlwaysLowest },
    };
    for (const eventCount of [3, 5]) {
      const log = { ...exampleWith(eventCount), seed: AlwaysLowest };
      assert.deepEqual(validateLogFor(snapshot, log, registry), Valid);
    }
  });

  // A database may give the fields of a record in another order.
  test("V2 the order of the fields does not matter", () => {
    const reversed = Object.fromEntries(
      Object.entries(Example.settings).reverse(),
    );
    const log: ReplayLog = JSON.parse(
      JSON.stringify({ ...Example, settings: reversed }),
    );
    assert.deepEqual(validateLogFor(snapshotAfter3(), log, registry), Valid);
  });
});

describe("invalid input", () => {
  const reasonOf = (log: ReplayLog, from = registry): string =>
    invalidReason(validateLog(log, from));
  const reasonFor = (log: ReplayLog, snapshot = snapshotAfter3()): string =>
    invalidReason(validateLogFor(snapshot, log, registry));
  const noAsk = "the main action Ask is not in the registry";

  test("I1 another version", () => {
    for (const version of [0, 2, null]) {
      assert.equal(
        // @ts-expect-error -- a log comes from outside, so the version can be missing
        reasonOf({ ...Example, version }),
        "this log has another version",
        `${version}`,
      );
    }
  });

  test("I2 an action of a client that is not in the registry", () => {
    const mainActions = [...threePlayers.mainActions, Ask];
    const log = newLog({ ...threePlayers, mainActions }, AlwaysLowest, 100);
    assert.equal(reasonOf(log), noAsk);
  });

  test("I3 the same action in an event", () => {
    const [first, ...others] = Example.events;
    assert.ok(first?.type === "MoveSent");
    const events = [{ ...first, action: "Ask" }, ...others];
    assert.equal(reasonOf({ ...Example, events }), noAsk);
  });

  test("I4 a turn type that is not in the registry", () => {
    assert.equal(
      reasonOf(Example, { ...registry, turnTypes: [] }),
      "the turn type SequentialMainTurn is not in the registry",
    );
  });

  test("I5 a log of another game", () => {
    const timeLimits = createTimeLimits(31, 10);
    const others = [
      { ...Example, seed: shortSeed(6) },
      { ...Example, settings: { ...Example.settings, timeLimits } },
    ];
    for (const log of others) {
      assert.equal(reasonFor(log), "this log is of another game");
    }
  });

  test("I6 a log with fewer events than the snapshot had", () => {
    assert.equal(
      reasonFor(exampleWith(2)),
      "this log ends before the snapshot",
    );
  });

  test("I7 a snapshot of a game with no log", () => {
    const snapshot = { ...snapshotAfter3(), eventCount: null };
    assert.equal(
      reasonFor(Example, snapshot),
      "this snapshot is of a game with no log",
    );
  });
});
