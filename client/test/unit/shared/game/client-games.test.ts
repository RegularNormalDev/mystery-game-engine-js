import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  SCENARIO_BLOCKS,
  finalAnswerGame,
  guessGame,
  guessingResponseGame,
  matchGame,
  playBlocksOf,
} from "../../../../src/shared/game/client-games.ts";

const sizes = {
  globalSize: 10,
  finalAnswerSetSize: 2,
  playerCount: 3,
  playerSetSize: 2,
};
const noLimits = { mainTurn: null, response: null };

describe("playBlocksOf", () => {
  test("a block left out stays open: a random seat and no time limit", () => {
    assert.deepEqual(playBlocksOf({}), {
      position: null,
      turnTime: null,
      responseTime: null,
    });
  });

  test("reads the position and both time limits", () => {
    const options = { position: 3, "turn-time": 30, "response-time": 10 };
    assert.deepEqual(playBlocksOf(options), {
      position: 3,
      turnTime: 30,
      responseTime: 10,
    });
  });

  test("animation adds its allowance to each limit, and no limit stays none", () => {
    const allowance = { turn: 23, response: 5 };
    const options = { "turn-time": 15, "response-time": 10 };
    assert.deepEqual(playBlocksOf(options, allowance), {
      position: null,
      turnTime: 38,
      responseTime: 15,
    });
    const turnOnly = playBlocksOf({ "turn-time": 15 }, allowance);
    assert.equal(turnOnly.responseTime, 20);
    assert.deepEqual(playBlocksOf({}, allowance), playBlocksOf({}));
  });
  test("a limit the engine refuses gets no allowance, so it is still refused", () => {
    const allowance = { turn: 23, response: 5 };
    const options = { "turn-time": 0, "response-time": -3 };
    assert.deepEqual(playBlocksOf(options, allowance), {
      position: null,
      turnTime: 0,
      responseTime: -3,
    });
  });
});

describe("the whole games take the blocks", () => {
  test("without a position the engine draws the seat", () => {
    const game = matchGame(sizes, playBlocksOf({}));
    assert.equal(game.chosenPositions, null);
    assert.deepEqual(game.timeLimits, noLimits);
    assert.equal(game.botCount, 2);
  });

  test("a chosen position is the client's only one", () => {
    const game = finalAnswerGame(sizes, playBlocksOf({ position: 3 }));
    assert.deepEqual(game.chosenPositions, [3]);
  });

  test("the response time is the turn time when it is left out", () => {
    const game = matchGame(sizes, playBlocksOf({ "turn-time": 30 }));
    assert.deepEqual(game.timeLimits, { mainTurn: 30, response: 30 });
  });

  test("a scenario sits the client at position 1, with no time limit", () => {
    const game = finalAnswerGame(null, SCENARIO_BLOCKS);
    assert.deepEqual(game.chosenPositions, [1]);
    assert.deepEqual(game.timeLimits, noLimits);
  });
});

describe("the tutorials keep their seat", () => {
  test("the client guesses at 1, and responds at 2", () => {
    assert.deepEqual(guessGame(sizes).chosenPositions, [1]);
    assert.deepEqual(guessingResponseGame(sizes).chosenPositions, [2]);
  });
});
