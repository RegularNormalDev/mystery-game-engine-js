// Cases S, M, V, T, G and I: prototype/deliverable4/interaction3/game-session
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { FinalAnswerAction } from "../../src/action/final-answer/final-answer.js";
import { GuessAction } from "../../src/action/guess/guess.js";
import {
  positionOfPlayer,
  sendMove,
  startGameSession,
  viewFor,
} from "../../src/game-session/game-session.js";
import {
  IsolatedRole,
  completeGame,
  isolatedGame,
  setSizesOf,
} from "../../src/game-settings/game-settings.js";
import { distributeItems } from "../../src/item-distribution/item-distribution.js";
import { Hidden } from "../../src/shared/hidden.js";
import { PlayerStatus } from "../../src/shared/player-status.js";
import { createTimeLimits } from "../../src/turn/turn.js";
import { Ask } from "../support/made-up-actions.js";
import { show, skip } from "../support/player-sets.js";
import { highest, lowest } from "../support/random-integers.js";
import { snapshotOf } from "../support/snapshot.js";

const { Active, Eliminated, Winner } = PlayerStatus;
const { Main, Chained } = IsolatedRole;
const START = 100;
const threePlayers = { ...completeGame(["a", "b", "c"]), globalSize: 10 };
const timed = { ...threePlayers, timeLimits: createTimeLimits(30, 10) };
const guess = (move) => ({ kind: GuessAction, move });
const answer = (move) => ({ kind: FinalAnswerAction, move });
const ask = { kind: Ask, move: "m" };

/** A session that starts at time 100. */
function start(settings = threePlayers, randomInteger = lowest) {
  return startGameSession(settings, START, randomInteger);
}

/** Each step is [playerId, move] or [playerId, move, now], on the same session. */
function play(session, ...steps) {
  return steps.map(([playerId, move, now = START]) =>
    sendMove(session, playerId, move, now, lowest),
  );
}

const viewOf = (session, playerId, now = START) =>
  viewFor(session, playerId, now, lowest);
const lastTurn = (view) => view.player.playedTurns.at(-1);
const statusesIn = (view) => view.player.players.map(({ status }) => status);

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
    const session = start(threePlayers, highest);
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

  test("S4 the position of each player, and none for a stranger", () => {
    const session = start();
    const positions = ["a", "b", "c", "z"].map((id) =>
      positionOfPlayer(session, id),
    );
    assert.deepEqual(positions, [1, 2, 3, null]);
  });
});

describe("moves", () => {
  test("M1 a valid move gives back the new view of its player", () => {
    const [view] = play(start(), ["a", guess([7, 9])]);
    assert.equal(view.player.position, 1);
    assert.deepEqual(view.player.subTurn.mainMove, [7, 9]);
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
    assert.equal(lastTurn(shown).outcome.shownItem, 7);
    assert.deepEqual(shown.positionsToAct, [2]);
  });

  test("M3 a correct Final Answer ends the game", () => {
    const [view] = play(start(), ["a", answer([1, 2])]);
    assert.equal(view.isGameOver, true);
    assert.deepEqual(statusesIn(view), [Winner, Active, Active]);
    assert.deepEqual(view.player.finalAnswerSet, [1, 2]);
    assert.deepEqual(view.positionsToAct, []);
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
});

describe("views", () => {
  const guessed = () => {
    const session = start();
    play(session, ["a", guess([7, 9])]);
    return session;
  };

  test("V1 a responder sees what to respond to", () => {
    const view = viewOf(guessed(), "b");
    assert.deepEqual(view.player.subTurn.mainMove, [7, 9]);
    assert.equal(view.player.subTurn.mainAction.actorPosition, 1);
    assert.deepEqual(view.positionsToAct, [2]);
  });

  test("V2 who has acted is seen, but not what they sent", () => {
    const session = guessed();
    play(session, ["b", skip]);
    const view = viewOf(session, "c");
    assert.deepEqual(view.player.subTurn.actedPositions, [2]);
    assert.deepEqual(view.positionsToAct, [3]);
    assert.equal(JSON.stringify(view).includes('"Skip"'), false);
  });

  test("V3 the shown item, and Hidden sets, as each player may know them", () => {
    const session = guessed();
    play(session, ["b", skip], ["c", show(7)]);
    const views = ["a", "b", "c"].map((id) => viewOf(session, id));
    assert.deepEqual(
      views.map((view) => lastTurn(view).outcome.shownItem),
      [7, Hidden, 7],
    );
    assert.ok(views.every((view) => view.partition === Hidden));
  });

  test("V4 changing a view does not change the game", () => {
    const session = guessed();
    const view = viewOf(session, "a");
    const before = snapshotOf(view);
    view.player.subTurn.mainMove.push(1);
    view.player.players[0].status = Winner;
    view.positionsToAct.push(3);
    assert.deepEqual(viewOf(session, "a"), before);
  });

  test("V5 in a whole match, nobody ever sees the sets of the others", () => {
    const session = start();
    play(session, ["a", answer([1, 2])]);
    for (const id of ["a", "b", "c"]) {
      assert.equal(viewOf(session, id).partition, Hidden);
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
    const view = viewOf(start(timed), "b", 130);
    assert.equal(lastTurn(view).position, 1);
    assert.equal(lastTurn(view).outcome, "OutOfTime");
    assert.deepEqual(view.positionsToAct, [2]);
    assert.equal(view.timeEndsAt, 160);
  });

  test("T3 a move that arrives too late is refused", () => {
    const session = start(timed);
    const [result] = play(session, ["a", guess([7, 9]), 135]);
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
    const [result] = play(session, ["a", guess([]), 110]);
    assert.equal(result.status, "Invalid");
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
    assert.equal(lastTurn(view).outcome.shownBy, 2);
    assert.equal(lastTurn(view).outcome.shownItem, 5);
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

describe("an isolated game", () => {
  const alone = (kind, role, changes = {}) => ({
    ...isolatedGame("a", kind, role),
    ...changes,
  });
  const isOverWithSets = (view) =>
    view.isGameOver === true && view.partition !== Hidden;

  test("G1 in the role Main, the client is position 1 and must act", () => {
    const session = start(alone(GuessAction, Main));
    assert.equal(positionOfPlayer(session, "a"), 1);
    assert.deepEqual(viewOf(session, "a").positionsToAct, [1]);
  });

  test("G2 the Engine shows the item at once, and the client sees every set", () => {
    const [view] = play(start(alone(GuessAction, Main)), ["a", guess([3])]);
    assert.equal(lastTurn(view).outcome.shownItem, 3);
    assert.equal(isOverWithSets(view), true);
    assert.deepEqual(view.partition.remainingItemSet, []);
  });

  test("G3 the Engine skips, and nobody wins", () => {
    const [view] = play(start(alone(GuessAction, Main)), ["a", guess([1])]);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2]);
    assert.equal(view.isGameOver, true);
    assert.ok(!statusesIn(view).includes(Winner));
  });

  test("G4 in the role Chained, the Engine has already guessed", () => {
    const session = start(alone(GuessAction, Chained));
    assert.equal(positionOfPlayer(session, "a"), 2);
    const view = viewOf(session, "a");
    assert.deepEqual(view.player.subTurn.mainMove, [1]);
    assert.deepEqual(view.positionsToAct, [2]);
  });

  test("G5 after the response the game is over", () => {
    const [view] = play(start(alone(GuessAction, Chained)), ["a", skip]);
    assert.equal(isOverWithSets(view), true);
  });

  test("G6 the Engine may guess an item of the client", () => {
    const settings = alone(GuessAction, Chained);
    const session = start(settings, lowThenHigh(setSizesOf(settings)));
    const [view] = play(session, ["a", show(3)]);
    assert.equal(lastTurn(view).outcome.shownItem, 3);
    assert.equal(view.isGameOver, true);
  });

  test("G7 a correct Final Answer wins", () => {
    const [view] = play(start(alone(FinalAnswerAction, Main)), [
      "a",
      answer([1]),
    ]);
    assert.equal(lastTurn(view).outcome, "Won");
    assert.equal(view.isGameOver, true);
  });

  test("G8 an incorrect one loses, and the game is over with no Winner", () => {
    const settings = alone(FinalAnswerAction, Main, { enginePlayers: 3 });
    const [view] = play(start(settings), ["a", answer([3])]);
    assert.equal(lastTurn(view).outcome, "Lost");
    assert.equal(view.isGameOver, true);
    assert.deepEqual(statusesIn(view), [Eliminated, Active, Active, Active]);
  });

  test("G9 the Engine responds for every position after the client", () => {
    const settings = alone(GuessAction, Chained, { enginePlayers: 3 });
    const [view] = play(start(settings), ["a", skip]);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2, 3, 4]);
    assert.equal(view.isGameOver, true);
  });

  test("G10 a made-up action, in both roles", () => {
    const [asked] = play(start(alone(Ask, Main)), ["a", ask]);
    assert.deepEqual(lastTurn(asked).outcome, ["a"]);
    assert.equal(asked.isGameOver, true);
    const [replied] = play(start(alone(Ask, Chained)), ["a", "b"]);
    assert.deepEqual(lastTurn(replied).outcome, ["b"]);
    assert.equal(replied.isGameOver, true);
  });

  test("G11 when the time of the client runs out, the Engine acts for them", () => {
    const settings = alone(GuessAction, Chained, {
      timeLimits: createTimeLimits(10),
    });
    const view = viewOf(start(settings), "a", 110);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2]);
    assert.equal(view.isGameOver, true);
  });
});

describe("invalid input", () => {
  /** Calls `send`, checks that the match did not change, and returns its result. */
  function refused(session, send) {
    const before = snapshotOf(session.match);
    const result = send(session);
    assert.deepEqual(session.match, before);
    return result;
  }
  const reasonOf = (session, playerId, move) =>
    refused(session, () => sendMove(session, playerId, move, START, lowest))
      .reason;

  test("I1 invalid settings start no session", () => {
    assert.deepEqual(startGameSession(completeGame(["a"]), START, lowest), {
      status: "Invalid",
      reason: "at least 2 players are needed",
    });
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
      sendMove(session, "a", guess([7, 9]), START, lowest).status,
      undefined,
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
    assert.equal(viewOf(session, "z").reason, reason);
  });

  test("I6 no move once the game is over", () => {
    const whole = start();
    play(whole, ["a", answer([1, 2])]);
    assert.equal(reasonOf(whole, "b", guess([7, 9])), "this game is over");
    const isolated = start(isolatedGame("a", GuessAction, Main));
    play(isolated, ["a", guess([3])]);
    assert.equal(reasonOf(isolated, "a", guess([3])), "this game is over");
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
        () =>
          sendMove(session, "a", { kind: Broken, move: "m" }, START, lowest),
        TypeError,
      ),
    );
  });
});

/**
 * The lowest numbers while the items are distributed, so the sets are as in
 * the cases, and then the highest: the Engine guesses the last item.
 *
 * @param {import("../../src/item-distribution/item-distribution.js").SetSizes} sizes
 */
function lowThenHigh(sizes) {
  let distributing = 0;
  distributeItems(sizes, (low) => {
    distributing += 1;
    return low;
  });
  let calls = 0;
  return (low, high) => {
    calls += 1;
    return calls <= distributing ? low : high;
  };
}
