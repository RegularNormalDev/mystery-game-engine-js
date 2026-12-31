// Cases S, R, V and I: prototype/deliverable5/interaction4/game/snapshot
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import {
  exportSession,
  markAway,
  pause,
  replaceWithBot,
} from "../../src/game/game-session.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import {
  completeGame,
  engineRegistry,
  validateGameSettings,
  validateRegistry,
} from "../../src/game/game-settings.ts";
import {
  matchWithKinds,
  settingsWithKinds,
  snapshotOf,
  validateSnapshot,
} from "../../src/game/snapshot.ts";
import { validateRandomState } from "../../src/randomness/randomness.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { Ask, Reply } from "../support/made-up-actions.ts";
import { skip } from "../support/player-sets.ts";
import { shortSeed } from "../support/random-states.ts";
import { changeable } from "../support/changeable.ts";
import { playedExample } from "../support/example-log.ts";
import { registryWith } from "../support/registries.ts";
import {
  START,
  answer,
  ask,
  guess,
  play,
  start,
  threePlayers,
  timed,
  viewOf,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { Registry } from "../../src/game/game-settings.ts";
import type { Snapshot } from "../../src/game/snapshot.ts";

const registry = engineRegistry();
const Vote = Object.freeze({ ...Reply, name: "Vote" });

/** S2: position 1 guessed, and nobody has responded yet. */
function guessedGame(): GameSession {
  const session = start();
  play(session, ["a", guess([7, 9])]);
  return session;
}

/** S3: a guess that everyone skipped, a lost turn, and a Final Answer. */
function threeTurnGame(): GameSession {
  const session = start(timed);
  play(session, ["a", guess([9, 10])], ["b", skip], ["c", skip]);
  viewOf(session, "a", 130);
  play(session, ["c", answer([1, 3]), 130]);
  return session;
}

/** R3: position 1 did the made-up action, and position 2 must reply. */
function askedGame(): GameSession {
  const mainActions = [...threePlayers.mainActions, Ask];
  const session = start({ ...threePlayers, mainActions });
  play(session, ["a", ask]);
  return session;
}

/** S8: `a` is away, a bot replaced `b`, and another bot plays from the start. */
function awayAndBotGame(): GameSession {
  const session = start({ ...completeGame(["a", "b"]), botCount: 1 });
  pause(session, START);
  neverInvalid(markAway(session, "a", START));
  neverInvalid(replaceWithBot(session, "b", START));
  return session;
}

/** S9: position 1 was away, so their turn passed. */
function passedTurnGame(): GameSession {
  const session = start();
  neverInvalid(markAway(session, "a", START));
  return session;
}

const saved = (session: GameSession): Snapshot => snapshotOf(session, null);

describe("from a session to a snapshot", () => {
  const actionNames = ["GuessAction", "FinalAnswerAction"];

  test("S1 a new session", () => {
    const { version, settings, match, seats, remainingTime } = saved(start());
    assert.equal(version, 3);
    assert.equal(saved(start()).eventCount, 0);
    assert.deepEqual(settings.mainActions, actionNames);
    assert.deepEqual(match.mainActions, actionNames);
    assert.equal(settings.turnType, "SequentialMainTurn");
    assert.equal(match.randomState, "AlwaysLowest");
    assert.equal(match.subTurn, null);
    assert.deepEqual(match.playedTurns, []);
    assert.equal(remainingTime, null);
    assert.deepEqual(
      seats.map(({ state }) => state),
      ["Present", "Present", "Present"],
    );
  });

  test("S2 an open sub turn", () => {
    const { subTurn } = saved(guessedGame()).match;
    assert.deepEqual(subTurn, {
      mainAction: { kind: "GuessAction", actorPosition: 1 },
      mainMove: [7, 9],
      required: [
        { kind: "GuessingResponseAction", actorPosition: 2 },
        { kind: "GuessingResponseAction", actorPosition: 3 },
      ],
      moves: [],
    });
  });

  test("S3 the finished turns, with their full outcomes", () => {
    const session = threeTurnGame();
    const { playedTurns } = saved(session).match;
    assert.deepEqual(
      playedTurns.map(({ action }) => action?.kind ?? null),
      ["GuessAction", null, "FinalAnswerAction"],
    );
    assert.deepEqual(
      playedTurns.map(({ outcome }) => outcome),
      session.match.playedTurns.map(({ outcome }) => outcome),
    );
  });

  test("S4 the random state is the seed and the counter", () => {
    const { match } = saved(start(threePlayers, shortSeed(5)));
    assert.deepEqual(match.randomState, { seed: shortSeed(5), counter: 11 });
  });

  test("S5 it can be written down as text and read again", () => {
    for (const session of [guessedGame(), threeTurnGame()]) {
      const snapshot = saved(session);
      assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
    }
  });

  test("S6 it is a copy", () => {
    const session = start();
    const snapshot = saved(session);
    const before = copyOf(snapshot);
    play(session, ["a", guess([7, 9])]);
    assert.deepEqual(snapshot, before);
  });

  test("S6 nothing in it is shared with the session", () => {
    const session = start();
    const before = copyOf(session);
    const { partition, seats } = saved(session);
    changeable(partition.globalItemSet).reverse();
    changeable(seats).reverse();
    assert.deepEqual(session, before);
  });

  test("S7 the remaining time", () => {
    assert.equal(snapshotOf(start(), 20).remainingTime, 20);
  });

  test("S8 the seats have their states, and keep the ID of their player", () => {
    assert.deepEqual(saved(awayAndBotGame()).seats, [
      { playerId: "a", position: 1, state: "Away" },
      { playerId: "b", position: 2, state: "Bot" },
      { playerId: null, position: 3, state: "Bot" },
    ]);
  });

  test("S9 a turn that passed because its player was away", () => {
    const [turn] = saved(passedTurnGame()).match.playedTurns;
    assert.equal(turn?.outcome, "Away");
    assert.equal(turn.action, null);
  });

  test("S10 how many events its replay log had, if it has one", () => {
    const session = playedExample(4);
    assert.equal(saved(session).eventCount, 4);
    assert.equal(saved({ ...session, log: null }).eventCount, null);
  });

  test("the example of the prototype, the whole snapshot", () => {
    const session = playedExample(1);
    assert.deepEqual(exportSession(session, 114), {
      version: 3,
      settings: {
        playerIds: ["a", "b"],
        botCount: 0,
        chosenPositions: null,
        finalAnswerSetSize: 1,
        playerSetSize: 1,
        globalSize: null,
        mainActions: actionNames,
        turnType: "SequentialMainTurn",
        timeLimits: { mainTurn: 30, response: 10 },
        mainTurnLimit: null,
        showSetsAtEnd: false,
      },
      partition: {
        globalItemSet: [1, 2, 3],
        subsets: [
          { kind: "FinalAnswerSet", items: [2], ownerPosition: null },
          { kind: "PlayerSet", items: [3], ownerPosition: 1 },
          { kind: "PlayerSet", items: [1], ownerPosition: 2 },
        ],
        remainingItemSet: [],
      },
      match: {
        mainActions: actionNames,
        players: [
          { position: 1, status: "Active" },
          { position: 2, status: "Active" },
        ],
        currentPosition: 1,
        subTurn: {
          mainAction: { kind: "GuessAction", actorPosition: 1 },
          mainMove: [1],
          required: [{ kind: "GuessingResponseAction", actorPosition: 2 }],
          moves: [],
        },
        playedTurns: [],
        randomState: { seed: shortSeed(5), counter: 4 },
      },
      seats: [
        { playerId: "a", position: 2, state: "Present" },
        { playerId: "b", position: 1, state: "Present" },
      ],
      remainingTime: 6,
      eventCount: 1,
    });
  });
});

/** The settings and the match of this session come back from its snapshot. */
function assertComesBack(session: GameSession, from: Registry): void {
  const { settings, match } = saved(session);
  assert.deepEqual(settingsWithKinds(settings, from), session.settings);
  assert.deepEqual(matchWithKinds(match, from), session.match);
}

describe("from a snapshot to the real actions", () => {
  test("R1 the same settings and the same match", () => {
    for (const session of [start(), guessedGame(), threeTurnGame()]) {
      assertComesBack(session, registry);
    }
  });

  test("R2 only the names count, and not their order", () => {
    const mainActions = [Ask, FinalAnswerAction, GuessAction];
    assertComesBack(guessedGame(), { ...registry, mainActions });
  });

  test("R3 an action of a client, and the one it requires", () => {
    const session = askedGame();
    assertComesBack(session, registryWith(Ask));
    const { subTurn } = matchWithKinds(saved(session).match, registryWith(Ask));
    assert.equal(subTurn?.mainAction.kind, Ask);
    assert.equal(subTurn?.required[0]?.kind, Reply);
  });
});

describe("valid snapshots", () => {
  const Valid = { status: "Valid" };

  test("V1 the snapshots of S1 to S4, S8 and S9", () => {
    const sessions = [
      start(),
      guessedGame(),
      threeTurnGame(),
      start(threePlayers, shortSeed(5)),
      awayAndBotGame(),
      passedTurnGame(),
    ];
    for (const session of sessions) {
      assert.deepEqual(validateSnapshot(saved(session), registry), Valid);
    }
  });

  test("V2 a registry with more actions, and one with the action of a client", () => {
    for (const session of [guessedGame(), askedGame()]) {
      const snapshot = saved(session);
      assert.deepEqual(validateSnapshot(snapshot, registryWith(Ask)), Valid);
    }
  });
});

describe("invalid input", () => {
  const fresh = saved(start());
  const reasonOf = (snapshot: Snapshot, from = registry): string =>
    invalidReason(validateSnapshot(snapshot, from));
  const withoutProperty = (record: object, property: string) =>
    Object.fromEntries(
      Object.entries(record).filter(([name]) => name !== property),
    );

  test("I1 another version", () => {
    for (const version of [2, 4, null]) {
      assert.equal(
        // @ts-expect-error -- a snapshot comes from outside, so the version can be missing
        reasonOf({ ...fresh, version }),
        "this snapshot has another version",
        `${version}`,
      );
    }
  });

  test("I2 an action of a client that is not in the registry", () => {
    assert.equal(
      reasonOf(saved(askedGame())),
      "the main action Ask is not in the registry",
    );
  });

  // The settings and the match of a session have the same names, so I2 alone
  // does not show that each place is checked.
  test("I2 in the settings, in the match, or in the open sub turn", () => {
    const { settings, match } = fresh;
    const mainActions = [...match.mainActions, "Ask"];
    const { subTurn } = saved(askedGame()).match;
    const snapshots = [
      { ...fresh, settings: { ...settings, mainActions } },
      { ...fresh, match: { ...match, mainActions } },
      { ...fresh, match: { ...match, subTurn } },
    ];
    for (const snapshot of snapshots) {
      const reason = reasonOf(snapshot);
      assert.equal(reason, "the main action Ask is not in the registry");
    }
  });

  test("I3 an action of the Engine that is not in the registry", () => {
    const onlyAnswers = { ...registry, mainActions: [FinalAnswerAction] };
    assert.equal(
      reasonOf(saved(threeTurnGame()), onlyAnswers),
      "the main action GuessAction is not in the registry",
    );
  });

  test("I4 a turn type that is not in the registry", () => {
    assert.equal(
      reasonOf(fresh, { ...registry, turnTypes: [] }),
      "the turn type SequentialMainTurn is not in the registry",
    );
  });

  test("I5 the action now requires another chained action, or none", () => {
    for (const requires of [Vote, null]) {
      assert.equal(
        reasonOf(saved(askedGame()), registryWith({ ...Ask, requires })),
        "the chained action Reply is not in the registry",
      );
    }
  });

  test("I6 a registry that is refused", () => {
    const incomplete = withoutProperty(Ask, "outcomeOf");
    // @ts-expect-error -- a client without a compiler can leave out a function
    const registries = [registryWith(Ask, Ask), registryWith(incomplete)];
    for (const refused of registries) {
      assert.equal(
        reasonOf(fresh, refused),
        invalidReason(validateRegistry(refused)),
      );
    }
  });

  test("I7 settings that are refused", () => {
    const changes = [
      { botCount: -1 },
      { timeLimits: createTimeLimits(0) },
      { mainActions: ["GuessAction"] },
    ];
    for (const change of changes) {
      const settings = { ...fresh.settings, ...change };
      const reason = invalidReason(
        validateGameSettings(settingsWithKinds(settings, registry)),
      );
      assert.equal(reasonOf({ ...fresh, settings }), reason);
    }
  });

  test("I8 a random state that is refused", () => {
    const seed = shortSeed(5);
    for (const randomState of [{ seed, counter: -1 }, { seed }]) {
      assert.equal(
        // @ts-expect-error -- a snapshot comes from outside, so the counter can be missing
        reasonOf({ ...fresh, match: { ...fresh.match, randomState } }),
        invalidReason(validateRandomState(randomState)),
      );
    }
  });
});
