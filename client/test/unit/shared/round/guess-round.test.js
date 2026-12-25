import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  InvalidGuess,
  SubsetKind,
  buildGlobalItemSet,
  createSubset,
  currentActor,
  partitionItemSet,
  playChainedAction,
} from "mystery-game-engine";

import {
  formatSets,
  formatShown,
  guessOutcomeOf,
  startGuessSubTurn,
} from "../../../../src/shared/round/guess-round.js";
import { partition } from "../../../support/round-sets.js";

describe("results of a round with a guess", () => {
  test("the sets are listed, then the Remaining Item Set", () => {
    assert.deepEqual(formatSets(partition), [
      "Final Answer Set: 7",
      "Player 1 set: 1 2",
      "Player 2 set: 3 4",
      "Remaining Item Set: 5 6",
    ]);
  });

  test("an empty Remaining Item Set is named, not left blank", () => {
    const lines = formatSets({ ...partition, remainingItemSet: [] });
    assert.equal(lines.at(-1), "Remaining Item Set: (none)");
  });

  test("a shown item names the item and the player", () => {
    assert.equal(formatShown(2, 7), "Shown: 7 by player 2");
  });

  test("when every player skipped, nothing is shown", () => {
    assert.equal(
      formatShown(null, null),
      "Shown: nothing, every player skipped",
    );
  });
});

describe("the sub turn after player 1's guess", () => {
  const globalItemSet = buildGlobalItemSet(7);
  const engineSets = partitionItemSet(globalItemSet, [
    createSubset(globalItemSet, SubsetKind.FinalAnswerSet, [7]),
    createSubset(globalItemSet, SubsetKind.PlayerSet, [1, 2], 1),
    createSubset(globalItemSet, SubsetKind.PlayerSet, [3, 4], 2),
    createSubset(globalItemSet, SubsetKind.PlayerSet, [5, 6], 3),
  ]);

  test("the others respond in turn order, player 2 first", () => {
    const subTurn = startGuessSubTurn(engineSets, [5], 3);
    assert.equal(currentActor(subTurn), 2);
    assert.deepEqual(subTurn.mainMove, [5]);
  });

  test("the engine refuses an invalid guess", () => {
    assert.throws(() => startGuessSubTurn(engineSets, [5, 5], 3), InvalidGuess);
  });

  test("the outcome says who skipped and who showed", () => {
    const started = startGuessSubTurn(engineSets, [5], 3);
    const skipped = playChainedAction(started, engineSets, { type: "Skip" });
    const shown = { type: "Show", item: 5 };
    const outcome = guessOutcomeOf(
      playChainedAction(skipped, engineSets, shown),
    );
    assert.deepEqual(outcome.skippedBy, [2]);
    assert.equal(outcome.shownBy, 3);
    assert.equal(outcome.shownItem, 5);
  });
});
