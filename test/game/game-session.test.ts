// Cases S, M, V, T and I: prototype/deliverable5/interaction1/game/game-session
// The cases of games with bots (G and B) are in game-session-bots.test.ts.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { changeable, changeableRecord } from "../support/changeable.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import { isInvalid } from "../../src/shared/verdict.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import {
  positionOfPlayer,
  sendMove,
  startGameSession,
  viewFor,
} from "../../src/game/game-session.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { Hidden } from "../../src/shared/hidden.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { Guess1 } from "../support/games.ts";
import { Ask, Reply } from "../support/made-up-actions.ts";
import { show, skip } from "../support/player-sets.ts";
import { AlwaysHighest, shortSeed } from "../support/random-states.ts";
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
  viewOf,
} from "../support/sessions.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSession } from "../../src/game/game-session.ts";

const { Active, Eliminated, Winner } = PlayerStatus;
const timed = { ...threePlayers, timeLimits: createTimeLimits(30, 10) };

/** The items of the Final Answer Set, and then of each Player Set. */
const setsOf = (session: GameSession) =>
  session.partition.subsets.map((subset) => subset.items);
/** The positions of a, b and c. */
const positionsOf = (session: GameSession) =>
  ["a", "b", "c"].map((id) => positionOfPlayer(session, id));

describe("starting", () => {
  test("S1 each player sees their own position and Player Set", () => {
    const session = start();
    const views = ["a", "b", "c"].map((id) => viewOf(session, id));
    assert.deepEqual(
      views.map((view) => [view.player.position, view.player.playerSet]),
      [
        [1, [3, 4]],
        [2, [5, 6]],
        [3, [7, 8]],
      ],
    );
    for (const view of views) {
      assert.deepEqual(statusesIn(view), [Active, Active, Active]);
      assert.deepEqual(view.positionsToAct, [1]);
      assert.equal(view.timeEndsAt, null);
      assert.equal(view.isGameOver, false);
    }
  });

  test("S2 each player gets a random position", () => {
    const session = start(threePlayers, AlwaysHighest);
    const positions = ["a", "b", "c"].map((id) =>
      positionOfPlayer(session, id),
    );
    assert.deepEqual(positions, [3, 1, 2]);
    assert.deepEqual(viewOf(session, "b").positionsToAct, [1]);
  });

  test("S3 the session keeps its own copy of the settings", () => {
    const settings = { ...threePlayers, playerIds: ["a", "b", "c"] };
    const session = start(settings);
    const before = viewOf(session, "a");
    settings.playerIds[0] = "z";
    settings.finalAnswerSetSize = 5;
    assert.deepEqual(viewOf(session, "a"), before);
  });

  // Object.freeze is shallow: the lists inside frozen settings still change.
  test("S3 frozen settings are copied too, with the lists inside them", () => {
    const settings = Object.freeze({
      ...threePlayers,
      playerIds: ["a", "b", "c"],
    });
    const session = start(settings);
    settings.playerIds[0] = "z";
    assert.deepEqual(session.settings.playerIds, ["a", "b", "c"]);
  });

  test("S4 the position of each player, and none for a stranger", () => {
    const session = start();
    const positions = ["a", "b", "c", "z"].map((id) =>
      positionOfPlayer(session, id),
    );
    assert.deepEqual(positions, [1, 2, 3, null]);
  });

  test("S5 the positions that the client chose", () => {
    const session = start({ ...threePlayers, chosenPositions: [2, 3, 1] });
    const positions = ["a", "b", "c"].map((id) =>
      positionOfPlayer(session, id),
    );
    assert.deepEqual(positions, [2, 3, 1]);
    assert.deepEqual(viewOf(session, "c").positionsToAct, [1]);
  });

  test("S6 the seed 5 gives the same session in every language", () => {
    const [first, second] = [shortSeed(5), shortSeed(5)].map((seed) =>
      start(threePlayers, seed),
    );
    assert.ok(first);
    assert.deepEqual(setsOf(first), [
      [4, 9],
      [7, 8],
      [2, 6],
      [5, 1],
    ]);
    assert.deepEqual(positionsOf(first), [2, 1, 3]);
    assert.deepEqual(second, first);
  });

  test("S7 different seeds give different sets, and every order of the players", () => {
    const sessions = [];
    for (let seed = 1; seed <= 200; seed += 1) {
      sessions.push(start(threePlayers, shortSeed(seed)));
    }
    const sets = sessions.map((session) => JSON.stringify(setsOf(session)));
    const orders = sessions.map((session) => positionsOf(session).join());
    assert.equal(new Set(sets).size, 200);
    assert.equal(new Set(orders).size, 6);
  });
});

describe("moves", () => {
  test("M1 a valid move gives back the new view of its player", () => {
    const [view] = play(start(), ["a", guess([7, 9])]);
    assert.equal(view.player.position, 1);
    assert.deepEqual(view.player.subTurn?.mainMove, [7, 9]);
    assert.deepEqual(view.positionsToAct, [2]);
  });

  test("M2 each responder gets their own view", () => {
    const session = start();
    const [, skipped, shown] = play(
      session,
      ["a", guess([7, 9])],
      ["b", skip],
      ["c", show(7)],
    );
    assert.deepEqual(skipped.positionsToAct, [3]);
    assert.equal(shown.player.subTurn, null);
    assert.equal(guessOutcomeOf(lastTurn(shown)).shownItem, 7);
    assert.deepEqual(shown.positionsToAct, [2]);
  });

  test("M3 a correct Final Answer ends the game", () => {
    const session = start();
    const [view] = play(session, ["a", answer([1, 2])]);
    assert.equal(view.isGameOver, true);
    assert.deepEqual(statusesIn(view), [Winner, Active, Active]);
    assert.deepEqual(view.positionsToAct, []);
    for (const id of ["a", "b", "c"]) {
      assert.deepEqual(viewOf(session, id).player.finalAnswerSet, [1, 2], id);
    }
  });

  test("M4 the last player left wins", () => {
    const [, view] = play(
      start(),
      ["a", answer([1, 3])],
      ["b", answer([1, 4])],
    );
    assert.deepEqual(statusesIn(view), [Eliminated, Eliminated, Winner]);
    assert.equal(view.isGameOver, true);
  });

  test("M5 a made-up main action works like any other", () => {
    const settings = {
      ...threePlayers,
      mainActions: [...threePlayers.mainActions, Ask],
    };
    const [, , view] = play(
      start(settings),
      ["a", ask],
      ["b", "a"],
      ["c", "b"],
    );
    assert.deepEqual(lastTurn(view).outcome, ["a", "b"]);
  });

  // A client need not freeze its kind: the session keeps it as it is.
  test("a made-up main action that is not frozen works too", () => {
    const Open = { ...Ask, requires: { ...Reply } };
    const settings = {
      ...threePlayers,
      mainActions: [...threePlayers.mainActions, Open],
    };
    const [, , view] = play(
      start(settings),
      ["a", { ...ask, kind: Open }],
      ["b", "a"],
      ["c", "b"],
    );
    assert.deepEqual(lastTurn(view).outcome, ["a", "b"]);
  });
});

describe("moves that use up no random number", () => {
  test("M6 invalid moves do not change what the bots do", () => {
    const settings = { ...completeGame(["a"]), globalSize: 10, botCount: 2 };
    const seed = shortSeed(5);
    const [plain, tried] = [start(settings, seed), start(settings, seed)];
    for (const refusedGuess of [guess([]), guess([3, 99])]) {
      assert.ok(isInvalid(sendMove(tried, "a", refusedGuess, START)));
    }
    const [plainView] = play(plain, ["a", guess([1, 2])]);
    const [triedView] = play(tried, ["a", guess([1, 2])]);
    assert.deepEqual(triedView, plainView);
  });
});

describe("views", () => {
  const guessed = () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    return session;
  };

  test("V1 a responder sees what to respond to, and what is allowed", () => {
    const view = viewOf(guessed(), "b");
    assert.deepEqual(view.player.subTurn?.mainMove, [7, 9]);
    assert.equal(view.player.subTurn?.mainAction.actorPosition, 1);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.deepEqual(view.player.allowedMoves, [skip]);
  });

  test("V2 who has acted is seen, but not what they sent", () => {
    const session = guessed();
    play(session, ["b", skip]);
    const view = viewOf(session, "c");
    assert.deepEqual(view.player.subTurn?.actedPositions, [2]);
    assert.deepEqual(view.positionsToAct, [3]);
    // 3 holds 7, so Skip is not among their allowed moves either.
    assert.equal(JSON.stringify(view).includes('"Skip"'), false);
  });

  test("V3 the shown item, and Hidden sets, as each player may know them", () => {
    const session = guessed();
    play(session, ["b", skip], ["c", show(7)]);
    const views = ["a", "b", "c"].map((id) => viewOf(session, id));
    assert.deepEqual(
      views.map((view) => guessOutcomeOf(lastTurn(view)).shownItem),
      [7, Hidden, 7],
    );
    assert.ok(views.every((view) => view.partition === Hidden));
  });

  test("V4 changing a view does not change the game", () => {
    for (const session of [start(), guessed()]) {
      const before = copyOf(session.match);
      const view = viewOf(session, "b");
      changeableRecord(entryAt(view.player.players, 0)).status = Winner;
      changeable(view.player.playerSet).push(1);
      changeable(view.positionsToAct).push(3);
      if (view.player.subTurn !== null) {
        assert.ok(Array.isArray(view.player.subTurn.mainMove));
        view.player.subTurn.mainMove.push(1);
        changeableRecord(view.player.subTurn.mainAction).actorPosition = 3;
        assert.ok(view.player.allowedMoves !== null);
        changeable(view.player.allowedMoves).push(show(1));
      }
      assert.deepEqual(session.match, before);
    }
  });

  test("V5 in the complete game, nobody ever sees the sets of the others", () => {
    const session = start();
    play(session, ["a", answer([1, 2])]);
    for (const id of ["a", "b", "c"]) {
      assert.equal(viewOf(session, id).partition, Hidden);
    }
  });

  test("V6 the sets are shown at the end, when the settings say so", () => {
    const session = start({ ...threePlayers, showSetsAtEnd: true });
    const ids = ["a", "b", "c"];
    assert.ok(ids.every((id) => viewOf(session, id).partition === Hidden));
    play(session, ["a", answer([1, 2])]);
    for (const id of ids) {
      assert.deepEqual(viewOf(session, id).partition, session.partition);
    }
  });

  test("V7 the seed and the counter are in no view, not even at the end", () => {
    const settings = {
      ...threePlayers,
      showSetsAtEnd: true,
      chosenPositions: [1, 2, 3],
    };
    const seed = shortSeed(123456789);
    const fresh = start(settings, seed);
    const responding = start(settings, seed);
    const over = start(settings, seed);
    play(responding, ["a", guess([7, 9])]);
    play(over, ["a", answer(setsOf(over)[0])]);
    assert.equal(viewOf(over, "a").isGameOver, true);
    for (const session of [fresh, responding, over]) {
      // They are in the session, and only there.
      assert.ok(JSON.stringify(session).includes(`"seed":"${seed}"`));
      for (const id of ["a", "b", "c"]) {
        const seen = JSON.stringify(viewOf(session, id));
        assert.ok(!seen.includes("123456789"), seen);
        assert.ok(!seen.includes("counter"), seen);
        assert.ok(!seen.includes("randomState"), seen);
      }
    }
  });
});

describe("time limits", () => {
  test("T1 the view says when the time ends", () => {
    const view = viewOf(start(timed), "a", 129);
    assert.deepEqual(view.positionsToAct, [1]);
    assert.equal(view.timeEndsAt, 130);
  });

  test("T2 asking for a view can apply a time limit", () => {
    const session = start(timed);
    const view = viewOf(session, "b", 130);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 160);
    // Everyone sees the lost turn, also the ones who did not ask.
    for (const id of ["a", "b", "c"]) {
      const seen = viewOf(session, id, 130);
      assert.equal(lastTurn(seen).position, 1, id);
      assert.equal(lastTurn(seen).outcome, "OutOfTime", id);
    }
  });

  test("T3 a move that arrives too late is refused", () => {
    const session = start(timed);
    const result = sendMove(session, "a", guess([7, 9]), 135);
    assert.deepEqual(result, {
      status: "Invalid",
      reason: "this player does not have to act now",
    });
    const view = viewOf(session, "b", 135);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 165);
  });

  test("T4 an invalid move does not start the time again", () => {
    const session = start(timed);
    const result = sendMove(session, "a", guess([]), 110);
    assert.equal(isInvalid(result), true);
    assert.equal(viewOf(session, "a", 111).timeEndsAt, 130);
  });

  test("T5 a move just in time is accepted", () => {
    const [view] = play(start(timed), ["a", guess([7, 9]), 129]);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 139);
  });

  test("T6 one call applies one time limit at most", () => {
    const view = viewOf(start(timed), "a", 500);
    assert.equal(view.player.playedTurns.length, 1);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 530);
  });

  test("T7 the Engine responds when the time of a response runs out", () => {
    const session = start(timed);
    play(session, ["a", guess([5, 9])]);
    const view = viewOf(session, "a", 110);
    assert.equal(guessOutcomeOf(lastTurn(view)).shownBy, 2);
    assert.equal(guessOutcomeOf(lastTurn(view)).shownItem, 5);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 140);
  });

  test("T8 with no time limit, the time never runs out", () => {
    assert.deepEqual(viewOf(start(), "a", 1000000).positionsToAct, [1]);
  });

  test("T9 once the game is over, no time is running", () => {
    const session = start(timed);
    play(session, ["a", answer([1, 2])]);
    const view = viewOf(session, "a", 1000000);
    assert.equal(view.player.playedTurns.length, 1);
    assert.equal(view.timeEndsAt, null);
  });
});

describe("invalid input", () => {
  /** Calls `send`, checks that the match did not change, and returns its result. */
  function refused<T>(session: GameSession, send: () => T): T {
    const before = copyOf(session.match);
    const result = send();
    assert.deepEqual(session.match, before);
    return result;
  }
  const reasonOf = (session: GameSession, playerId: string, move: unknown) =>
    invalidReason(
      refused(session, () => sendMove(session, playerId, move, START)),
    );

  test("I1 invalid settings start no session: 1 player and no bots", () => {
    assert.deepEqual(
      startGameSession(completeGame(["a"]), START, shortSeed(5)),
      {
        status: "Invalid",
        reason: "at least 2 players are needed",
      },
    );
  });

  test("I2 a player who does not have to act", () => {
    assert.equal(
      reasonOf(start(), "b", guess([7, 9])),
      "this player does not have to act now",
    );
  });

  test("I3 an invalid guess, and the player can try again", () => {
    const session = start();
    assert.equal(
      reasonOf(session, "a", guess([3, 99])),
      "item is not in the global item set",
    );
    assert.equal(
      isInvalid(sendMove(session, "a", guess([7, 9]), START)),
      false,
    );
  });

  test("I4 an invalid response", () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    assert.equal(
      reasonOf(session, "b", show(7)),
      "no matching item: the response must be Skip",
    );
  });

  test("I5 a player who is not in the game", () => {
    const session = start();
    const reason = "this player is not in the game";
    assert.equal(reasonOf(session, "z", guess([7, 9])), reason);
    assert.equal(invalidReason(viewFor(session, "z", START)), reason);
  });

  test("I6 no move once the game is over", () => {
    const whole = start();
    play(whole, ["a", answer([1, 2])]);
    assert.equal(reasonOf(whole, "b", guess([7, 9])), "this game is over");
    assert.equal(reasonOf(whole, "a", guess([7, 9])), "this game is over");
    const tutorial = start(Guess1);
    play(tutorial, ["a", guess([3])]);
    assert.equal(reasonOf(tutorial, "a", guess([3])), "this game is over");
  });

  test("I7 the reason of an action that the client added", () => {
    const settings = {
      ...threePlayers,
      mainActions: [...threePlayers.mainActions, Ask],
    };
    const session = start(settings);
    play(session, ["a", ask]);
    assert.equal(reasonOf(session, "b", "c"), "this reply is not allowed");
  });

  test("I8 a mistake in the code of an action is not hidden", () => {
    const Broken = Object.freeze({
      ...Ask,
      acceptMainMove: () => {
        throw new TypeError("a mistake");
      },
    });
    const settings = {
      ...threePlayers,
      mainActions: [...threePlayers.mainActions, Broken],
    };
    const session = start(settings);
    refused(session, () =>
      assert.throws(
        () => sendMove(session, "a", { kind: Broken, move: "m" }, START),
        TypeError,
      ),
    );
  });

  test("I9 something that is not a seed starts no session", () => {
    const tooShort = "0".repeat(63);
    const capitals = "A".repeat(64);
    for (const seed of [5, tooShort, capitals, undefined]) {
      assert.deepEqual(
        // @ts-expect-error -- a client without a compiler can give anything as the seed
        startGameSession(threePlayers, START, seed),
        {
          status: "Invalid",
          reason:
            "the seed must be a text of 64 characters, each one from 0 to 9 or from a to f",
        },
        `${seed}`,
      );
    }
  });
});
