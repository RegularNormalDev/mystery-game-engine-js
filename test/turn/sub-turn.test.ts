// Cases G, A, R, E, U, I and P: prototype/deliverable5/interaction1/turn/sub-turn
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { RandomState } from "../../src/randomness/randomness.ts";
import { requiredActions, startMainAction } from "../../src/action/action.ts";
import {
  allowedChainedMoves,
  currentActor,
  isSubTurnOver,
  playChainedAction,
  playForEliminated,
  randomChainedMove,
  startSubTurn,
} from "../../src/turn/sub-turn.ts";
import { Ask, InvalidMove } from "../support/made-up-actions.ts";
import { partitionOf, tenItems } from "../support/partitions.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  stateOfSeed,
} from "../support/random-states.ts";
import { copyOf } from "../../src/shared/copy.ts";
import type { SubTurn } from "../../src/turn/sub-turn.ts";

const P = partitionOf(tenItems, [1, 2], [3, 4], [5, 6], [7, 8], [9, 10]);
const ask = startMainAction(Ask, 1, false);

/** The sub turn of `Ask` by position 1, with the others in this order. */
function start(order = [2, 3, 4, 1]) {
  return startSubTurn(ask, "m", requiredActions(ask, order));
}

/** Each move is played on the sub turn that the one before returned. */
function play(subTurn: SubTurn, ...moves: readonly unknown[]) {
  return moves.reduce<SubTurn>(
    (current, move) => playChainedAction(current, P, move),
    subTurn,
  );
}

const asked = (subTurn: SubTurn) =>
  subTurn.required.map((action) => action.actorPosition);
const movesOf = (subTurn: SubTurn) =>
  subTurn.moves.map(({ position, move }) => [position, move]);

describe("how it goes", () => {
  test("G1 the others must act, in order, and 2 is first", () => {
    const subTurn = start();
    assert.deepEqual(asked(subTurn), [2, 3, 4]);
    assert.equal(currentActor(subTurn), 2);
    assert.equal(isSubTurnOver(subTurn), false);
  });

  test("G2 a move that ends it leaves the others out", () => {
    const subTurn = play(start(), "end");
    assert.equal(isSubTurnOver(subTurn), true);
    assert.deepEqual(movesOf(subTurn), [[2, "end"]]);
  });

  test("G3 another move passes to the next player", () => {
    const subTurn = play(start(), "a");
    assert.equal(isSubTurnOver(subTurn), false);
    assert.equal(currentActor(subTurn), 3);
  });

  test("G4 it ends at the first move that ends it", () => {
    const subTurn = play(start(), "b", "end");
    assert.equal(isSubTurnOver(subTurn), true);
    assert.deepEqual(movesOf(subTurn), [
      [2, "b"],
      [3, "end"],
    ]);
  });

  test("G5 it ends when everyone has acted", () => {
    assert.equal(isSubTurnOver(play(start(), "a", "a", "a")), true);
  });

  test("G6 the order is always the one received", () => {
    const subTurn = start([4, 2, 3, 1]);
    assert.deepEqual(asked(subTurn), [4, 2, 3]);
    assert.equal(currentActor(subTurn), 4);
  });

  test("G7 in the smallest match only position 2 acts", () => {
    const subTurn = play(start([2, 1]), "a");
    assert.equal(isSubTurnOver(subTurn), true);
  });
});

describe("the allowed moves", () => {
  test("A1 the ones of position 2, who must act", () => {
    assert.deepEqual(allowedChainedMoves(start(), P), ["a", "b", "end"]);
  });

  test("A2 position 4 has only one allowed move", () => {
    assert.deepEqual(allowedChainedMoves(play(start(), "a", "a"), P), ["a"]);
  });
});

describe("a random move", () => {
  test("R1 one allowed move of the current actor; the sub turn does not change", () => {
    const subTurn = start();
    const before = copyOf(subTurn);
    assert.equal(randomChainedMove(subTurn, P, AlwaysLowest).chosen, "a");
    assert.equal(randomChainedMove(subTurn, P, AlwaysHighest).chosen, "end");
    assert.deepEqual(subTurn, before);
  });

  test("R2 position 4 has only one allowed move", () => {
    assert.equal(
      randomChainedMove(play(start(), "a", "a"), P, AlwaysHighest).chosen,
      "a",
    );
  });
});

describe("eliminated players", () => {
  /** The sub turn after the engine's moves; the random state is checked apart. */
  const forEliminated = (
    subTurn: SubTurn,
    eliminated: readonly number[],
    randomState: RandomState = AlwaysLowest,
  ) => playForEliminated(subTurn, P, eliminated, randomState).chosen;

  test("E1 the engine acts for an eliminated player", () => {
    const subTurn = forEliminated(start(), [2]);
    assert.deepEqual(movesOf(subTurn), [[2, "a"]]);
    assert.equal(currentActor(subTurn), 3);
  });

  test("E2 the engine's move can end the sub turn", () => {
    const subTurn = forEliminated(start(), [2], AlwaysHighest);
    assert.deepEqual(movesOf(subTurn), [[2, "end"]]);
    assert.equal(isSubTurnOver(subTurn), true);
  });

  test("E3 the engine acts for every eliminated player", () => {
    const subTurn = forEliminated(start(), [2, 3, 4]);
    assert.equal(isSubTurnOver(subTurn), true);
    assert.equal(subTurn?.moves.length, 3);
  });

  test("E4 it waits for a player who is still in the match, with the same random state", () => {
    const subTurn = start();
    assert.deepEqual(playForEliminated(subTurn, P, [3], stateOfSeed(5)), {
      chosen: subTurn,
      randomState: stateOfSeed(5),
    });
  });

  test("E5 after a player's own move, the engine acts for the next", () => {
    const subTurn = forEliminated(play(start(), "a"), [3]);
    assert.deepEqual(movesOf(subTurn), [
      [2, "a"],
      [3, "a"],
    ]);
    assert.equal(currentActor(subTurn), 4);
  });

  test("E6 with nobody eliminated nothing changes, not even the random state", () => {
    const subTurn = start();
    assert.deepEqual(playForEliminated(subTurn, P, [], stateOfSeed(5)), {
      chosen: subTurn,
      randomState: stateOfSeed(5),
    });
  });

  test("E7 the second move uses the random state that the first one returned", () => {
    const played = playForEliminated(start(), P, [2, 3], stateOfSeed(2));
    assert.deepEqual(movesOf(played.chosen), [
      [2, "b"],
      [3, "a"],
    ]);
    assert.equal(currentActor(played.chosen), 4);
    const first = randomChainedMove(start(), P, stateOfSeed(2));
    const afterFirst = playChainedAction(start(), P, first.chosen);
    const second = randomChainedMove(afterFirst, P, first.randomState);
    assert.deepEqual(played.randomState, second.randomState);
  });
});

describe("the sub turn passed in stays as it was", () => {
  test("U1 a move gives a new sub turn", () => {
    const subTurn = start();
    const before = copyOf(subTurn);
    const after = playChainedAction(subTurn, P, "a");
    assert.equal(currentActor(after), 3);
    assert.deepEqual(subTurn, before);
    assert.equal(currentActor(subTurn), 2);
  });

  test("U2 playForEliminated gives a new sub turn", () => {
    const subTurn = start();
    const before = copyOf(subTurn);
    playForEliminated(subTurn, P, [2], AlwaysLowest);
    assert.deepEqual(subTurn, before);
    assert.deepEqual(subTurn?.moves, []);
  });
});

describe("invalid input", () => {
  test("I1 the error of the chained action propagates, and nothing is kept", () => {
    const subTurn = start();
    assert.throws(() => playChainedAction(subTurn, P, "c"), InvalidMove);
    assert.deepEqual(subTurn?.moves, []);
    assert.equal(currentActor(subTurn), 2);
  });
});

describe("precondition failures", () => {
  const over = /sub turn is already over/;

  test("P1 nobody acts after a move that ended it", () => {
    assert.throws(() => play(start(), "end", "a"), over);
  });

  test("P2 nobody acts after everyone has acted", () => {
    assert.throws(() => play(start(), "a", "a", "a", "a"), over);
  });

  test("P3 a sub turn needs somebody to act", () => {
    assert.throws(() => startSubTurn(ask, "m", []), /needs somebody to act/);
  });

  test("P4 nobody has to act in a sub turn that is over", () => {
    assert.throws(() => allowedChainedMoves(play(start(), "end"), P), over);
  });
});
