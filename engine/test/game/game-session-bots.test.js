// Cases G and B: prototype/deliverable4/interaction5/game/game-session
// Games with bots. The other cases are in game-session.test.js.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { FinalAnswerAction } from "../../src/action/final-answer.js";
import { GuessAction } from "../../src/action/guess.js";
import {
  isGameOver,
  positionOfPlayer,
  sendMove,
  viewFor,
} from "../../src/game/game-session.js";
import { completeGame } from "../../src/game/game-settings.js";
import { pickRandomItems } from "../../src/randomness/randomness.ts";
import { Hidden } from "../../src/shared/hidden.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { createTimeLimits } from "../../src/turn/turn.js";
import { Guess1 } from "../support/games.js";
import { Ask } from "../support/made-up-actions.js";
import { show, skip } from "../support/player-sets.ts";
import {
  START,
  answer,
  ask,
  guess,
  lastTurn,
  play,
  start,
  statusesIn,
  viewOf,
  winnersIn,
} from "../support/sessions.js";

const { Active, Eliminated, Winner } = PlayerStatus;
const isOverWithSets = (view) =>
  view.isGameOver === true && view.partition !== Hidden;

describe("one main turn, against a bot", () => {
  const onlyAnswers = { ...Guess1, mainActions: [FinalAnswerAction] };
  const responding = { ...Guess1, chosenPositions: [2] };

  test("G1 the client is at position 1 and must act", () => {
    const session = start(Guess1);
    assert.equal(positionOfPlayer(session, "a"), 1);
    assert.deepEqual(viewOf(session, "a").positionsToAct, [1]);
  });

  test("G2 the bot shows the item at once, and the client sees every set", () => {
    const [view] = play(start(Guess1), ["a", guess([3])]);
    assert.equal(lastTurn(view).outcome.shownItem, 3);
    assert.equal(isOverWithSets(view), true);
    assert.deepEqual(view.partition.remainingItemSet, []);
  });

  test("G3 the bot skips, and nobody wins", () => {
    const [view] = play(start(Guess1), ["a", guess([1])]);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2]);
    assert.equal(view.isGameOver, true);
    assert.deepEqual(winnersIn(view), []);
  });

  test("G4 at position 2, the bot has already guessed", () => {
    const session = start(responding);
    assert.equal(positionOfPlayer(session, "a"), 2);
    const view = viewOf(session, "a");
    assert.deepEqual(view.player.subTurn.mainMove, [1]);
    assert.deepEqual(view.positionsToAct, [2]);
    assert.deepEqual(view.player.allowedMoves, [skip]);
  });

  test("G5 after the response the game is over", () => {
    const [view] = play(start(responding), ["a", skip]);
    assert.equal(isOverWithSets(view), true);
  });

  test("G6 the bot may guess an item of the client", () => {
    const session = start(responding, 72);
    assert.deepEqual(session.partition, start(responding).partition);
    const [view] = play(session, ["a", show(3)]);
    assert.equal(lastTurn(view).outcome.shownItem, 3);
    assert.equal(view.isGameOver, true);
  });

  test("G7 a correct Final Answer wins", () => {
    const [view] = play(start(onlyAnswers), ["a", answer([1])]);
    assert.equal(lastTurn(view).outcome, "Won");
    assert.equal(view.isGameOver, true);
  });

  test("G8 an incorrect one loses, and the game is over with no Winner", () => {
    const settings = { ...onlyAnswers, botCount: 3 };
    const [view] = play(start(settings), ["a", answer([3])]);
    assert.equal(lastTurn(view).outcome, "Lost");
    assert.equal(view.isGameOver, true);
    assert.deepEqual(statusesIn(view), [Eliminated, Active, Active, Active]);
  });

  test("G9 the bots after the client skip too", () => {
    const settings = { ...responding, botCount: 3 };
    const [view] = play(start(settings), ["a", skip]);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2, 3, 4]);
    assert.equal(view.isGameOver, true);
  });

  test("G10 a made-up action, at position 1 and then at position 2", () => {
    const onlyAsk = { ...Guess1, mainActions: [Ask] };
    const [asked] = play(start(onlyAsk), ["a", ask]);
    assert.deepEqual(lastTurn(asked).outcome, ["a"]);
    assert.equal(asked.isGameOver, true);
    const replying = { ...onlyAsk, chosenPositions: [2] };
    const [replied] = play(start(replying), ["a", "b"]);
    assert.deepEqual(lastTurn(replied).outcome, ["b"]);
    assert.equal(replied.isGameOver, true);
  });

  test("G11 when the time of the client runs out, the Engine acts for them", () => {
    const settings = { ...responding, timeLimits: createTimeLimits(10) };
    const view = viewOf(start(settings), "a", 110);
    assert.deepEqual(lastTurn(view).outcome.skippedBy, [2]);
    assert.equal(view.isGameOver, true);
  });

  test("G12 without showSetsAtEnd, nothing is shown when nobody won", () => {
    const settings = { ...Guess1, showSetsAtEnd: false };
    const [view] = play(start(settings), ["a", guess([1])]);
    assert.equal(view.isGameOver, true);
    assert.equal(view.partition, Hidden);
    assert.equal(view.player.finalAnswerSet, Hidden);
  });

  test("G13 the bot at 1 can win before the client acts", () => {
    const session = start({ ...onlyAnswers, chosenPositions: [2] });
    const view = viewOf(session, "a");
    assert.deepEqual(lastTurn(view).move, [1]);
    assert.equal(lastTurn(view).outcome, "Won");
    assert.equal(view.isGameOver, true);
    assert.deepEqual(view.positionsToAct, []);
  });
});

describe("bots in longer games", () => {
  const withBots = { ...completeGame(["a"]), botCount: 2, globalSize: 10 };

  test("B1 the bots skip, and the bot at 2 wins, all in the same call", () => {
    const [view] = play(start(withBots), ["a", guess([9, 10])]);
    assert.deepEqual(view.player.playedTurns[0].outcome.skippedBy, [2, 3]);
    assert.equal(lastTurn(view).position, 2);
    assert.deepEqual(lastTurn(view).move, [1, 2]);
    assert.deepEqual(statusesIn(view), [Active, Winner, Active]);
    assert.equal(view.isGameOver, true);
  });

  test("B2 once the client is eliminated, the bots finish the match", () => {
    const session = start(withBots);
    play(session, ["a", answer([1, 3])]);
    const view = viewOf(session, "a");
    assert.equal(view.player.players[0].status, Eliminated);
    assert.equal(view.isGameOver, true);
    assert.equal(winnersIn(view).length, 1);
  });

  test("B3 a game with a limit is over after its last main turn", () => {
    const settings = {
      ...withBots,
      mainActions: [GuessAction, Ask],
      mainTurnLimit: 2,
    };
    const session = start(settings);
    const [guessed] = play(session, ["a", guess([9, 10])]);
    assert.deepEqual(guessed.player.subTurn.mainMove, [1, 2]);
    assert.deepEqual(guessed.player.subTurn.actedPositions, [3]);
    assert.deepEqual(guessed.positionsToAct, [1]);
    const [skipped] = play(session, ["a", skip]);
    assert.equal(skipped.player.playedTurns.length, 2);
    assert.equal(skipped.isGameOver, true);
    assert.deepEqual(winnersIn(skipped), []);
  });

  test("B4 somebody wins before the limit", () => {
    const settings = { ...withBots, mainTurnLimit: 6 };
    const [view] = play(start(settings), ["a", answer([1, 2])]);
    assert.equal(view.player.playedTurns.length, 1);
    assert.equal(view.isGameOver, true);
  });

  test("B5 the bot never waits, and never plays for a player of the client", () => {
    const settings = {
      ...completeGame(["a", "b"]),
      botCount: 1,
      chosenPositions: [3, 1],
      mainActions: [GuessAction],
      mainTurnLimit: 3,
      globalSize: 10,
    };
    const session = start(settings);
    const [view] = play(session, ["b", guess([9, 10])]);
    assert.deepEqual(view.player.subTurn.actedPositions, [2]);
    assert.deepEqual(view.positionsToAct, [3]);
    assert.deepEqual(viewOf(session, "a").player.allowedMoves, [skip]);
  });

  const randomGames = { ...withBots, botCount: 3, globalSize: null };

  test("B6 a client who only guesses: every game has exactly one Winner", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const view = playOut(randomGames, seed, guessFirstItems);
      assert.equal(winnersIn(view).length, 1);
    }
  });

  test("B7 only Final Answers: one Winner, after 4 main turns at most", () => {
    const settings = { ...randomGames, mainActions: [FinalAnswerAction] };
    for (let seed = 1; seed <= 200; seed += 1) {
      const view = playOut(settings, seed, randomAnswer);
      assert.equal(winnersIn(view).length, 1);
      assert.ok(view.player.playedTurns.length <= 4);
    }
  });

  test("B8 with a limit of 5, the game is over after 5 main turns, or before with a Winner", () => {
    const settings = { ...randomGames, mainTurnLimit: 5 };
    for (let seed = 1; seed <= 200; seed += 1) {
      const view = playOut(settings, seed, guessFirstItems);
      const turns = view.player.playedTurns.length;
      assert.ok(turns === 5 || (turns < 5 && winnersIn(view).length === 1));
    }
  });

  test("B9 when the time of the client runs out, the bots go on", () => {
    const settings = {
      ...withBots,
      timeLimits: createTimeLimits(10),
      mainActions: [GuessAction],
      mainTurnLimit: 4,
    };
    const view = viewOf(start(settings), "a", 110);
    assert.equal(view.player.playedTurns[0].outcome, "OutOfTime");
    assert.deepEqual(view.player.subTurn.mainMove, [1, 2]);
    assert.equal(view.player.subTurn.mainAction.actorPosition, 2);
    assert.deepEqual(view.player.subTurn.actedPositions, [3]);
    assert.deepEqual(view.positionsToAct, [1]);
    assert.equal(view.timeEndsAt, 120);
  });
});

/** The main move of `a`: a guess of the first items. */
function guessFirstItems(view, clientRandomState) {
  const size = view.player.finalAnswerSetSize;
  const move = guess(view.player.globalItemSet.slice(0, size));
  return { chosen: move, randomState: clientRandomState };
}

/**
 * The main move of `a`: a Final Answer of random items. The client has its own
 * random state, apart from the one of the match.
 */
function randomAnswer(view, clientRandomState) {
  const { globalItemSet, finalAnswerSetSize } = view.player;
  const items = pickRandomItems(
    globalItemSet,
    finalAnswerSetSize,
    clientRandomState,
  );
  return { chosen: answer(items.chosen), randomState: items.randomState };
}

/**
 * One game where `a` sends `mainMoveOf` on their main turns, and the first
 * allowed move on a response, until it is over.
 *
 * @returns {import("../../src/game/game-session.js").SessionView} The last view of `a`.
 */
function playOut(settings, seed, mainMoveOf) {
  const session = start(settings, seed);
  let view = viewFor(session, "a", START);
  let clientRandomState = seed;
  while (!isGameOver(session)) {
    let move = view.player.allowedMoves?.[0];
    if (move === undefined) {
      const main = mainMoveOf(view, clientRandomState);
      move = main.chosen;
      clientRandomState = main.randomState;
    }
    view = sendMove(session, "a", move, START);
    assert.equal(view.status, undefined, view.reason);
  }
  return view;
}
