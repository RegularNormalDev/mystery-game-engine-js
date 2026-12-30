// Cases T, I and P: prototype/deliverable5/interaction2/action/guess
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  GuessAction,
  Hidden,
  InvalidGuess,
  acceptGuess,
  guessOutcomeSeenBy,
  outcomeOfGuess,
} from "../../src/action/guess.ts";
import {
  GuessingResponseAction,
  acceptResponse,
  allowedResponses,
  matchingItems,
} from "../../src/action/guessing-response.ts";
import {
  ActionChoice,
  InvalidMove,
  activeOrPassive,
  automaticMove,
  requiredActions,
  startMainAction,
  validateMainAction,
} from "../../src/action/action.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import {
  SubsetKind,
  partitionItemSet,
} from "../../src/item/item-collection.ts";
import {
  partitionOf,
  tenItems,
  threePlayerPartition,
} from "../support/partitions.ts";
import { show, skip } from "../support/player-sets.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  stateOfSeed,
} from "../support/random-states.ts";
import {
  guessOf,
  matchWith,
  playMain,
  respond,
  withRandomState,
} from "../support/matches.ts";
import { InvalidResponse } from "../../src/action/guessing-response.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import { guessOutcomeOf, lastTurnIn } from "../support/outcomes.ts";
import type { PlayerMove } from "../../src/action/action.ts";
import type { GuessOutcome } from "../../src/action/guess.ts";
import type { Response } from "../../src/action/guessing-response.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { MatchState } from "../../src/match/match.ts";
import type { Status } from "../../src/shared/player-status.ts";
import type { Cases } from "../support/cases.ts";

const P = threePlayerPartition;
const Q = partitionOf(tenItems, [1, 2, 9], [3, 4], [5, 6], [7, 8]);
const S = partitionOf([1, 2, 3], [1], [2], [3]);

const positions = [2, 3, 1];
const guessAction = startMainAction(GuessAction, 1, false);
const playerResponse = (
  position: number,
  move: Response,
): PlayerMove<Response> => ({ position, move });

/** The outcome of a guess by position 1, with these responses. */
function outcome(
  guess: readonly Item[],
  responses: readonly PlayerMove<Response>[],
  partition = P,
  order = positions,
): GuessOutcome {
  acceptGuess(partition, guess);
  const required = requiredActions(guessAction, order);
  return outcomeOfGuess(guessAction, guess, required, responses);
}

const nothingShown = (guess: readonly Item[]): GuessOutcome => ({
  guesserPosition: 1,
  guess,
  skippedBy: [2, 3],
  shownBy: null,
  shownItem: null,
});
const bothSkip = [playerResponse(2, skip), playerResponse(3, skip)];
const thirdShows7 = [playerResponse(2, skip), playerResponse(3, show(7))];
const outcomeT9 = () => outcome([7, 9], thirdShows7);

describe("checks the guess", () => {
  test("T1 items of both other players are accepted", () => {
    assert.deepEqual(acceptGuess(P, [5, 7]), [5, 7]);
  });

  test("T2 the guesser may bluff with their own items", () => {
    assert.deepEqual(acceptGuess(P, [3, 4]), [3, 4]);
  });

  test("T3 the items of the Final Answer Set are a guess like any", () => {
    assert.deepEqual(acceptGuess(P, [1, 2]), [1, 2]);
  });

  test("T4 the size follows the Final Answer Set", () => {
    assert.deepEqual(acceptGuess(Q, [3, 4, 7]), [3, 4, 7]);
  });

  test("T5 a guess is active even in the smallest game", () => {
    const guesses = [[1], [2], [3]];
    for (const guess of guesses) {
      assert.deepEqual(acceptGuess(S, guess), guess);
    }
    assert.equal(activeOrPassive(guesses), ActionChoice.Active);
  });
});

describe("asks the others", () => {
  test("T6 a player still in the match makes a guess", () => {
    assert.deepEqual(guessAction, { kind: GuessAction, actorPosition: 1 });
  });

  test("T7 every player but the guesser must respond", () => {
    assert.deepEqual(
      requiredActions(guessAction, positions),
      [2, 3].map((actorPosition) => ({
        kind: GuessingResponseAction,
        actorPosition,
      })),
    );
  });
});

describe("gives the outcome", () => {
  test("T8 the first shown item ends the sub turn", () => {
    assert.deepEqual(outcome([5, 7], [playerResponse(2, show(5))]), {
      guesserPosition: 1,
      guess: [5, 7],
      skippedBy: [],
      shownBy: 2,
      shownItem: 5,
    });
  });

  test("T9 a later player shows after a skip", () => {
    assert.deepEqual(outcomeT9(), {
      guesserPosition: 1,
      guess: [7, 9],
      skippedBy: [2],
      shownBy: 3,
      shownItem: 7,
    });
  });

  test("T10 the engine's move for an eliminated player counts, with any random state", () => {
    const allowed = allowedResponses(matchingItems(P, 3, [7, 9]));
    const automatic = automaticMove(allowed, stateOfSeed(5)).chosen;
    const responses = [playerResponse(2, skip), playerResponse(3, automatic)];
    assert.deepEqual(outcome([7, 9], responses), outcomeT9());
  });

  test("T11 nobody wins with the items of the Final Answer Set", () => {
    assert.deepEqual(outcome([1, 2], bothSkip), nothingShown([1, 2]));
  });

  test("T12 everyone skips on items no other player holds", () => {
    for (const guess of [
      [3, 4],
      [9, 10],
      [1, 3],
    ]) {
      assert.deepEqual(outcome(guess, bothSkip), nothingShown(guess));
    }
  });

  test("T19 the smallest game shows only the other player's item", () => {
    const play = (guess: readonly Item[], response: Response) =>
      outcome(guess, [playerResponse(2, response)], S, [2, 1]);
    assert.equal(play([1], skip).shownBy, null);
    assert.equal(play([2], skip).shownBy, null);
    assert.equal(play([3], show(3)).shownItem, 3);
    assert.equal(play([3], show(3)).shownBy, 2);
  });
});

describe("as a main action", () => {
  test("T20 the kind gives the same outcome as outcomeOfGuess", () => {
    const required = requiredActions(guessAction, positions);
    const guess = [7, 9];
    assert.deepEqual(
      GuessAction.outcomeOf(P, guessAction, guess, required, thirdShows7),
      outcomeT9(),
    );
  });

  test("T21 a guess changes no status", () => {
    const sameAsFinalAnswerSet = outcome([1, 2], bothSkip);
    for (const guessOutcome of [outcomeT9(), sameAsFinalAnswerSet]) {
      assert.equal(GuessAction.statusAfter(guessOutcome), PlayerStatus.Active);
    }
  });

  test("the kind checks the guess and hides the item as the module does", () => {
    assert.deepEqual(GuessAction.acceptMainMove(P, [5, 7]), [5, 7]);
    assert.deepEqual(
      GuessAction.outcomeSeenBy(outcomeT9(), 2),
      guessOutcomeSeenBy(outcomeT9(), 2),
    );
  });
});

describe("when the Engine makes the guess", () => {
  test("T22 any items of the Global Item Set", () => {
    const guesses = [AlwaysLowest, AlwaysHighest].map(
      (randomState) => GuessAction.randomMainMove(P, randomState).chosen,
    );
    assert.deepEqual(guesses, [
      [1, 2],
      [10, 1],
    ]);
    for (const guess of guesses) {
      assert.deepEqual(acceptGuess(P, guess), guess);
    }
  });

  test("T23 the size follows the Final Answer Set, with any random state", () => {
    const guess = GuessAction.randomMainMove(Q, stateOfSeed(5)).chosen;
    assert.equal(new Set(guess).size, 3);
    assert.ok(guess.every((item) => tenItems.includes(item)));
  });

  test("T24 a complete main action that cannot end a match", () => {
    assert.equal(validateMainAction(GuessAction).status, "Valid");
    assert.equal(GuessAction.canEndMatch, false);
  });
});

describe("hides the item", () => {
  test("T13 the guesser sees the shown item", () => {
    assert.equal(guessOutcomeSeenBy(outcomeT9(), 1).shownItem, 7);
  });

  test("T14 the player who showed it sees the shown item", () => {
    assert.equal(guessOutcomeSeenBy(outcomeT9(), 3).shownItem, 7);
  });

  test("T15 anyone else sees everything but the item", () => {
    const full = outcomeT9();
    const seen = guessOutcomeSeenBy(full, 2);
    assert.deepEqual(seen, { ...full, shownItem: Hidden });
    assert.equal(full.shownItem, 7);
  });

  test("T16 with nothing shown everyone sees the same", () => {
    const full = outcome([1, 2], bothSkip);
    for (const position of positions) {
      assert.deepEqual(guessOutcomeSeenBy(full, position), full);
    }
  });

  test("T17 an item that can be deduced is still hidden", () => {
    const partition = partitionOf(tenItems, [1], [3, 4], [5, 6], [7, 8]);
    const full = outcome([7], thirdShows7, partition);
    assert.equal(guessOutcomeSeenBy(full, 2).shownItem, Hidden);
  });

  test("T18 the guesser cannot tell whether another could be shown", () => {
    const seenWith = (third: readonly Item[]) => {
      const partition = partitionOf(tenItems, [1, 2], [3, 4], [5, 6], third);
      const shown = acceptResponse(partition, 3, [7, 8], show(7));
      const responses = [playerResponse(2, skip), playerResponse(3, shown)];
      return guessOutcomeSeenBy(outcome([7, 8], responses, partition), 1);
    };
    assert.deepEqual(seenWith([7, 8]), seenWith([7, 9]));
  });
});

describe("invalid input", () => {
  const sizeDiffers = "size differs from the Final Answer Set";
  const rejected: Cases<
    [name: string, partition: Partition, guess: Item[], reason: string]
  > = [
    ["I1 an empty guess", P, [], "guess must not be empty"],
    ["I2 a duplicate item", P, [3, 3], "duplicate item"],
    ["I3 an unknown item", P, [3, 99], "item is not in the global item set"],
    [
      "I4 the whole set",
      P,
      tenItems,
      "guess must be smaller than the global item set",
    ],
    ["I5 too few items", P, [3], sizeDiffers],
    ["I6 too many items", P, [3, 4, 7], sizeDiffers],
    ["I7 the size of another set", Q, [3, 7], sizeDiffers],
  ];
  const invalidGuess = (reason: string) => (error: unknown) => {
    assert.ok(error instanceof InvalidGuess);
    assert.equal(error.reason, reason);
    assert.match(error.message, /expected .*, got \[/);
    return true;
  };

  for (const [name, partition, guess, reason] of rejected) {
    test(name, () => {
      assert.throws(() => acceptGuess(partition, guess), invalidGuess(reason));
    });
  }
});

describe("in a match", () => {
  const P4 = partitionOf(tenItems, [1, 2], [3, 4], [5, 6], [7, 8], [9, 10]);
  const guessed = (
    match: MatchState,
    guess: readonly Item[],
    partition = P,
  ): MatchState => playMain(match, partition, guessOf(guess));
  const lastOutcome = (match: MatchState): GuessOutcome =>
    guessOutcomeOf(lastTurnIn(match.playedTurns));
  const statusesOf = (match: MatchState): readonly Status[] =>
    match.players.map((player) => player.status);
  const { Active } = PlayerStatus;

  test("M1 a guess starts a sub turn, and no turn is finished yet", () => {
    const match = guessed(matchWith(3), [5, 7]);
    assert.equal(match.subTurn?.required[0]?.actorPosition, 2);
    assert.deepEqual(match.subTurn?.moves, []);
    assert.deepEqual(match.playedTurns, []);
  });

  test("M2 a shown item ends the sub turn, and the turn is kept", () => {
    const match = respond(guessed(matchWith(3), [5, 7]), P, show(5));
    assert.equal(match.subTurn, null);
    assert.equal(lastOutcome(match).shownBy, 2);
    assert.equal(lastOutcome(match).shownItem, 5);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
  });

  test("M3 guessing the items of the Final Answer Set wins nothing", () => {
    const match = respond(guessed(matchWith(3), [1, 2]), P, skip, skip);
    assert.equal(lastOutcome(match).shownBy, null);
    assert.deepEqual(lastOutcome(match).skippedBy, [2, 3]);
    assert.ok(match.players.every((player) => player.status === Active));
  });

  test("M5 the engine responds at once for an eliminated player", () => {
    const match = guessed(matchWith(3, 2), [5, 9]);
    assert.equal(match.subTurn, null);
    assert.equal(lastOutcome(match).shownItem, 5);
  });

  test("M6 after the engine skips, the next player must act", () => {
    const match = guessed(matchWith(3, 2), [7, 9]);
    assert.deepEqual(match.subTurn?.moves, [{ position: 2, move: skip }]);
    assert.equal(match.subTurn?.required[1]?.actorPosition, 3);
  });

  test("M7 the engine responds after a player", () => {
    const match = respond(guessed(matchWith(3, 3), [7, 9]), P, skip);
    assert.equal(lastOutcome(match).shownBy, 3);
    assert.equal(lastOutcome(match).shownItem, 7);
  });

  test("M8 the engine picks at random", () => {
    const shown = [AlwaysLowest, AlwaysHighest].map(
      (randomState) =>
        lastOutcome(
          guessed(withRandomState(matchWith(3, 2), randomState), [5, 6]),
        ).shownItem,
    );
    assert.deepEqual(shown, [5, 6]);
  });

  test("M9 eliminated players respond too", () => {
    const given = { ...matchWith(4, 1, 2), currentPosition: 3 };
    const match = respond(guessed(given, [5, 1], P4), P4, skip);
    assert.deepEqual(lastOutcome(match).skippedBy, [4, 1]);
    assert.equal(lastOutcome(match).shownBy, 2);
    assert.equal(lastOutcome(match).shownItem, 5);
  });

  test("M16 the players after a shown item are not asked", () => {
    const asked = guessed(matchWith(4), [7, 8], P4);
    const match = respond(asked, P4, skip, show(8));
    assert.equal(match.subTurn, null);
    assert.deepEqual(lastOutcome(match).skippedBy, [2]);
    assert.equal(lastOutcome(match).shownBy, 3);
    assert.equal(lastOutcome(match).shownItem, 8);
  });

  test("M17 the last player can show the item", () => {
    const asked = guessed(matchWith(4), [9, 1], P4);
    const match = respond(asked, P4, skip, skip, show(9));
    assert.deepEqual(lastOutcome(match).skippedBy, [2, 3]);
    assert.equal(lastOutcome(match).shownBy, 4);
    assert.equal(lastOutcome(match).shownItem, 9);
  });

  test("I8 an invalid guess starts no sub turn and keeps no turn", () => {
    const match = matchWith(3);
    assert.throws(() => guessed(match, [3, 99]), InvalidGuess);
    assert.equal(match.subTurn, null);
    assert.deepEqual(match.playedTurns, []);
  });

  test("I9 an invalid response leaves the same player to respond", () => {
    const asked = guessed(matchWith(3), [5, 1]);
    for (const response of [skip, show(1)]) {
      assert.throws(() => respond(asked, P, response), InvalidResponse);
    }
    assert.deepEqual(asked.subTurn?.moves, []);
  });
});

describe("precondition failures", () => {
  const required = requiredActions(guessAction, positions);
  const judge =
    (guess: readonly Item[], responses: readonly PlayerMove<Response>[]) =>
    () =>
      outcomeOfGuess(guessAction, guess, required, responses);
  const inOrder = /respondedBy is the start of responders, in order/;

  test("P1 there must be something to guess", () => {
    const partition = neverInvalid(
      partitionItemSet(tenItems, [
        { kind: SubsetKind.PlayerSet, items: [3], ownerPosition: 1 },
      ]),
    );
    assert.throws(() => acceptGuess(partition, [3, 7]), {
      message: /no Final Answer Set/,
    });
  });

  test("P2 an eliminated player makes no guess", () => {
    assert.throws(() => startMainAction(GuessAction, 1, true), /eliminated/);
  });

  test("P3 only one item is shown per guess", () => {
    const responses = [playerResponse(2, show(5)), playerResponse(3, show(7))];
    assert.throws(
      judge([5, 7], responses),
      /shown is none or shown is the last of responses/,
    );
  });

  test("P4 the sub turn must be over", () => {
    assert.throws(
      judge([1, 2], [playerResponse(2, skip)]),
      /shown is not none or size\(responses\) is equal to size\(responders\)/,
    );
  });

  test("P5 an eliminated player is not left out", () => {
    assert.throws(judge([1, 2], [playerResponse(3, skip)]), inOrder);
  });

  test("P6 the guesser does not respond", () => {
    const responses = [playerResponse(2, skip), playerResponse(1, show(3))];
    assert.throws(judge([3, 4], responses), inOrder);
  });
});

describe("the error contract", () => {
  test("InvalidGuess is an InvalidMove that gives its reason", () => {
    const error = new InvalidGuess("duplicate item", [3, 3], 2);
    assert.ok(error instanceof InvalidMove);
    assert.equal(typeof error.reason, "string");
    assert.equal(error.name, "InvalidGuess");
  });
});
