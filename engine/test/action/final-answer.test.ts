// Cases T, W, I, A, F and P: prototype/deliverable4/interaction5/action/final-answer
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FinalAnswerOutcome,
  FinalAnswerCorrectness,
  InvalidFinalAnswer,
  acceptFinalAnswer,
  evaluateFinalAnswer,
  outcomeOfFinalAnswer,
  FinalAnswerAction,
} from "../../src/action/final-answer.ts";
import {
  SubsetKind,
  partitionItemSet,
} from "../../src/item/item-collection.ts";
import {
  ActionChoice,
  InvalidMove,
  activeOrPassive,
  requiredActions,
  startMainAction,
  validateMainAction,
} from "../../src/action/action.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { isMatchOver } from "../../src/match/match.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import type { Correctness } from "../../src/action/final-answer.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { MatchState } from "../../src/match/match.ts";
import type { Status } from "../../src/shared/player-status.ts";
import type { Cases } from "../support/cases.ts";
import { pickRandomItems } from "../../src/randomness/randomness.ts";
import { AlwaysHighest, AlwaysLowest } from "../support/random-states.ts";
import { answerOf, matchWith, playMain } from "../support/matches.ts";
import { partitionOf, tenItems } from "../support/partitions.ts";

const { Correct, Incorrect } = FinalAnswerCorrectness;
const { Won, Lost } = FinalAnswerOutcome;

const globalItemSet = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** A partition whose Final Answer Set holds these items. */
function withFinalAnswerSet(items: readonly Item[]): Partition {
  const kind = SubsetKind.FinalAnswerSet;
  return neverInvalid(
    partitionItemSet(globalItemSet, [{ kind, items, ownerPosition: null }]),
  );
}

const P = withFinalAnswerSet([1, 3, 9]);

function assertInvalidAnswer(judge: () => unknown, reason: string): void {
  assert.throws(judge, (error) => {
    assert.ok(error instanceof InvalidFinalAnswer);
    assert.equal(error.reason, reason);
    assert.match(error.message, /expected .*, got \[/);
    return true;
  });
}

// A broken contract must not look like a player's invalid answer.
function assertPreconditionFails(call: () => unknown, message: RegExp): void {
  assert.throws(call, (error) => {
    assert.ok(error instanceof Error);
    assert.ok(!(error instanceof InvalidFinalAnswer));
    assert.match(error.message, message);
    return true;
  });
}

describe("game results", () => {
  const correctnessCases: Cases<
    [name: string, items: Item[], finalAnswer: Item[], correctness: Correctness]
  > = [
    ["T1 the same items are correct", [1, 3, 9], [1, 3, 9], Correct],
    ["T2 order is ignored", [1, 3, 9], [9, 1, 3], Correct],
    ["T3 one missing item is incorrect", [1, 3, 9], [1, 3, 8], Incorrect],
    ["T4 a single item is correct", [1], [1], Correct],
    ["T5 a single incorrect item is incorrect", [1], [2], Incorrect],
  ];

  for (const [name, items, finalAnswer, correctness] of correctnessCases) {
    test(name, () => {
      const partition = withFinalAnswerSet(items);
      assert.equal(evaluateFinalAnswer(partition, finalAnswer), correctness);
    });
  }

  test("W1 a correct answer wins", () => {
    assert.equal(outcomeOfFinalAnswer(P, [1, 3, 9]), Won);
  });

  test("W2 an incorrect answer loses", () => {
    assert.equal(outcomeOfFinalAnswer(P, [1, 3, 8]), Lost);
  });
});

describe("invalid input", () => {
  const sizeDiffers = "size differs from the Final Answer Set";
  const unknownItem = "item is not in the global item set";
  const invalidCases: Cases<
    [name: string, items: Item[], finalAnswer: Item[], reason: string]
  > = [
    ["I1 fewer items", [1, 3, 9], [1, 3], sizeDiffers],
    ["I2 more items", [1, 3, 9], [1, 3, 9, 5], sizeDiffers],
    ["I3 an empty answer", [1, 3, 9], [], "empty answer"],
    ["I4 a duplicate, same size", [1, 3, 9], [1, 1, 3], "duplicate item"],
    ["I5 a duplicate, more items", [1, 3, 9], [1, 1, 3, 9], "duplicate item"],
    ["I6 an empty answer to one item", [1], [], "empty answer"],
    ["I8 an unknown item", [1, 3, 9], [1, 3, 99], unknownItem],
    ["I9 unknown is checked before size", [1, 3, 9], [99], unknownItem],
  ];

  for (const [name, items, finalAnswer, reason] of invalidCases) {
    test(name, () => {
      const partition = withFinalAnswerSet(items);
      assertInvalidAnswer(
        () => evaluateFinalAnswer(partition, finalAnswer),
        reason,
      );
    });
  }

  test("I7 an invalid answer has no outcome", () => {
    assertInvalidAnswer(() => outcomeOfFinalAnswer(P, []), "empty answer");
  });
});

describe("precondition failures", () => {
  test("P1 the partition has no Final Answer Set", () => {
    const kind = SubsetKind.PlayerSet;
    const partition = neverInvalid(
      partitionItemSet(globalItemSet, [{ kind, items: [1], ownerPosition: 1 }]),
    );
    assertPreconditionFails(
      () => evaluateFinalAnswer(partition, [1]),
      /no Final Answer Set/,
    );
  });
});

describe("as an action", () => {
  const action = () => startMainAction(FinalAnswerAction, 1, false);
  const smallest = neverInvalid(
    partitionItemSet(
      [1, 2, 3],
      [{ kind: SubsetKind.FinalAnswerSet, items: [1], ownerPosition: null }],
    ),
  );

  test("A1 a player still in the match starts a Final Answer", () => {
    assert.deepEqual(action(), { kind: FinalAnswerAction, actorPosition: 1 });
  });

  test("A2 a Final Answer requires nothing next", () => {
    assert.deepEqual(requiredActions(action(), [1, 2, 3]), []);
  });

  test("A3 in the smallest game every move is allowed", () => {
    assert.equal(evaluateFinalAnswer(smallest, [1]), Correct);
    assert.equal(evaluateFinalAnswer(smallest, [2]), Incorrect);
    assert.equal(evaluateFinalAnswer(smallest, [3]), Incorrect);
  });

  test("A4 a Final Answer is active even in the smallest game", () => {
    assert.equal(activeOrPassive([[1], [2], [3]]), ActionChoice.Active);
  });

  test("A5 an incorrect answer is accepted too: allowed is not correct", () => {
    assert.deepEqual(acceptFinalAnswer(P, [1, 3, 9]), [1, 3, 9]);
    assert.deepEqual(acceptFinalAnswer(P, [1, 3, 8]), [1, 3, 8]);
  });

  test("A6 the kind gives the outcome", () => {
    const outcomeFor = (answer: readonly Item[]) =>
      FinalAnswerAction.outcomeOf(P, action(), answer, [], []);
    assert.equal(outcomeFor([1, 3, 9]), Won);
    assert.equal(outcomeFor([1, 3, 8]), Lost);
  });

  test("A7 a won answer makes a Winner, a lost one eliminates", () => {
    assert.equal(FinalAnswerAction.statusAfter(Won), PlayerStatus.Winner);
    assert.equal(FinalAnswerAction.statusAfter(Lost), PlayerStatus.Eliminated);
  });

  test("A8 everyone sees the outcome of a Final Answer", () => {
    for (const outcome of [Won, Lost]) {
      for (const position of [1, 2, 3]) {
        assert.equal(
          FinalAnswerAction.outcomeSeenBy(outcome, position),
          outcome,
        );
      }
    }
  });

  test("I10 acceptFinalAnswer refuses what evaluateFinalAnswer refuses", () => {
    const refused: Cases<[answer: Item[], reason: string]> = [
      [[1, 3], "size differs from the Final Answer Set"],
      [[], "empty answer"],
      [[1, 1, 3], "duplicate item"],
      [[1, 3, 99], "item is not in the global item set"],
    ];
    for (const [answer, reason] of refused) {
      assertInvalidAnswer(() => acceptFinalAnswer(P, answer), reason);
      assertInvalidAnswer(
        () => FinalAnswerAction.acceptMainMove(P, answer),
        reason,
      );
    }
  });

  test("P4 an eliminated player gives no Final Answer", () => {
    assert.throws(
      () => startMainAction(FinalAnswerAction, 1, true),
      /eliminated/,
    );
  });
});

describe("when the Engine gives the Final Answer", () => {
  test("A9 any items of the Global Item Set, of the size of the Final Answer Set", () => {
    const answers = [AlwaysLowest, AlwaysHighest].map(
      (randomState) => FinalAnswerAction.randomMainMove(P, randomState).chosen,
    );
    assert.deepEqual(answers, [
      [1, 2, 3],
      [9, 1, 2],
    ]);
    for (const answer of answers) {
      assert.deepEqual(acceptFinalAnswer(P, answer), answer);
    }
  });

  test("A10 a complete main action that can end a match", () => {
    assert.equal(validateMainAction(FinalAnswerAction).status, "Valid");
    assert.equal(FinalAnswerAction.canEndMatch, true);
  });
});

describe("in a match", () => {
  const M = partitionOf(tenItems, [1, 2], [3, 4], [5, 6], [7, 8]);
  const answered = (
    match: MatchState,
    answer: readonly Item[],
    partition = M,
  ): MatchState => playMain(match, partition, answerOf(answer));
  const statusesOf = (match: MatchState): readonly Status[] =>
    match.players.map((player) => player.status);
  const { Active, Eliminated, Winner } = PlayerStatus;
  const atPosition2 = () => ({ ...matchWith(3, 1), currentPosition: 2 });

  test("F2 a correct answer makes the only Winner and ends the match", () => {
    const match = answered(matchWith(3), [1, 2]);
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
    assert.equal(isMatchOver(match), true);
  });

  test("F3 an incorrect answer eliminates, and the turn is kept as Lost", () => {
    const match = answered(matchWith(3), [1, 3]);
    assert.deepEqual(statusesOf(match), [Eliminated, Active, Active]);
    assert.equal(isMatchOver(match), false);
    assert.equal(match.playedTurns.at(-1)?.outcome, Lost);
  });

  test("F5 the last Active player wins without giving a Final Answer", () => {
    const picked = pickRandomItems(tenItems, 2, AlwaysHighest);
    const answer = neverInvalid(picked).chosen;
    const match = answered(atPosition2(), answer);
    assert.deepEqual(statusesOf(match), [Eliminated, Eliminated, Winner]);
    assert.equal(
      match.players.filter((player) => player.status === Winner).length,
      1,
    );
  });

  test("F6 with 2 players, one incorrect answer makes the other win", () => {
    const match = answered(matchWith(2), [1, 3]);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner]);
  });

  test("F7 with 2 players, a correct answer leaves the other Active", () => {
    const match = answered(matchWith(2), [2, 1]);
    assert.deepEqual(statusesOf(match), [Winner, Active]);
  });

  test("F8 a correct answer makes only that player the Winner", () => {
    const match = answered(atPosition2(), [1, 2]);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner, Active]);
  });

  test("F9 in the smallest game, an incorrect answer makes the other win", () => {
    const smallest = partitionOf([1, 2, 3], [1], [2], [3]);
    const match = answered(matchWith(2), [3], smallest);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner]);
  });

  test("F10 an invalid answer changes no status and keeps no turn", () => {
    const match = matchWith(3);
    for (const answer of [[], [1, 1], [1, 99], [1]]) {
      assert.throws(() => answered(match, answer), InvalidFinalAnswer);
    }
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.deepEqual(match.playedTurns, []);
  });
});

describe("the error contract", () => {
  test("InvalidFinalAnswer is an InvalidMove that gives its reason", () => {
    const error = new InvalidFinalAnswer("empty answer", [], 2);
    assert.ok(error instanceof InvalidMove);
    assert.equal(typeof error.reason, "string");
    assert.equal(error.name, "InvalidFinalAnswer");
  });
});
