// Cases T, L, I and P: prototype/deliverable5/interaction3/turn/turn
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type {
  TogetherMatch,
  WaitingMatch,
} from "../support/made-up-turn-types.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { matchWithStatus, startMatch } from "../../src/match/match.ts";
import { playMainAction } from "../../src/turn/main-turn.ts";
import {
  InvalidActor,
  createTimeLimits,
  currentTimeLimit,
  playForAway,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "../../src/turn/turn.ts";
import { InvalidMove } from "../support/made-up-actions.ts";
import { Together, Waiting } from "../support/made-up-turn-types.ts";
import { threePlayerPartition } from "../support/partitions.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  stateOfSeed,
} from "../support/random-states.ts";
import { show, skip } from "../support/player-sets.ts";
import { copyOf } from "../../src/shared/copy.ts";
import type { Item } from "../../src/item/item-collection.ts";
import type { MatchState } from "../../src/match/match.ts";
import type { TurnType } from "../../src/turn/turn.ts";

const P = threePlayerPartition;
const mainActions = [GuessAction, FinalAnswerAction];

/** The match of `Together`: 3 players, all on `waiting`, and no moves. */
function together(waiting = [1, 2, 3]): TogetherMatch {
  const match = startMatch(3, mainActions, AlwaysLowest);
  return { ...match, waiting, moves: [], lost: null };
}

type Move = readonly [position: number, move: unknown];

/** Each move is a [position, move] pair, played on the match the one before returned. */
function submit(
  turnType: TurnType,
  match: MatchState,
  ...moves: readonly Move[]
) {
  return moves.reduce<MatchState>(
    (current, [position, move]) =>
      submitMove(turnType, current, P, position, move),
    match,
  );
}

const mustAct = (match: MatchState, turnType = Together) =>
  positionsToAct(turnType, match);
/** What `Together` keeps in its match; the case fails when it is not there. */
function keptIn(match: MatchState): TogetherMatch {
  assert.ok("waiting" in match && "moves" in match);
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- only Together gives these fields
  return match as TogetherMatch;
}

const keptMoves = (match: MatchState) =>
  keptIn(match).moves.map(({ position }) => position);

/** Position 1 guessed, and 2 and then 3 must respond. */
function withGuess(guess: readonly Item[], match: MatchState = together()) {
  const chosen = { kind: GuessAction, move: guess };
  return playMainAction(match, P, chosen, [2, 3, 1]);
}

describe("who must act, and what comes next", () => {
  test("T1 a move takes the player off the list and is kept", () => {
    const match = submit(Together, together(), [2, "a"]);
    assert.deepEqual(mustAct(match), [1, 3]);
    assert.deepEqual(keptIn(match).moves, [{ position: 2, move: "a" }]);
  });

  test("T2 when the list is empty the next turn starts", () => {
    const match = submit(Together, together(), [2, "a"], [3, "a"], [1, "a"]);
    assert.deepEqual(keptMoves(match), [2, 3, 1]);
    assert.deepEqual(mustAct(match), [1, 2, 3]);
  });

  test("T3 one player on the list works in the same way", () => {
    const match = submit(Together, together([1]), [1, "a"]);
    assert.deepEqual(mustAct(match), [1, 2, 3]);
  });

  const lostTurns = [
    ["T4 when the time runs out", runOutOfTime, "OutOfTime"],
    ["T14 when a player is away", playForAway, "Away"],
  ] as const;
  for (const [name, playLostTurn, outcome] of lostTurns) {
    test(`${name} the next turn starts`, () => {
      const afterMove = submit(Together, together(), [2, "a"]);
      const match = playLostTurn(Together, afterMove, P);
      assert.deepEqual(keptMoves(match), [2]);
      assert.deepEqual(mustAct(match), [1, 2, 3]);
      assert.equal(keptIn(match).lost, outcome);
    });
  }

  test("T5 the match passed in stays as it was", () => {
    const match = together();
    const before = copyOf(match);
    submit(Together, match, [2, "a"]);
    assert.deepEqual(match, before);
  });
});

describe("while a sub turn is open", () => {
  test("T6 only its current actor must act: the main turn waits", () => {
    assert.deepEqual(mustAct(withGuess([5, 6])), [2]);
  });

  test("T7 a response passes to the next one", () => {
    const match = submit(Together, withGuess([7, 9]), [2, skip]);
    assert.deepEqual(mustAct(match), [3]);
  });

  test("T8 when the sub turn is over the turn type says what comes next", () => {
    const match = submit(Together, withGuess([5, 6]), [2, show(5)]);
    assert.equal(match.subTurn, null);
    assert.equal(guessOutcomeOf(entryAt(match.playedTurns, 0)).shownItem, 5);
    assert.deepEqual(mustAct(match), [1, 2, 3]);
  });

  test("T9 when the time runs out the engine responds at random", () => {
    const shown = [AlwaysLowest, AlwaysHighest].map((randomState) => {
      const given = { ...withGuess([5, 6]), randomState };
      const match = runOutOfTime(Together, given, P);
      assert.deepEqual(keptIn(match).waiting, [1, 2, 3]);
      return guessOutcomeOf(entryAt(match.playedTurns, 0)).shownItem;
    });
    assert.deepEqual(shown, [5, 6]);
  });

  test("T10 the engine skips only when the player has no guessed item", () => {
    const match = runOutOfTime(Together, withGuess([7, 9]), P);
    assert.deepEqual(match.subTurn?.moves, [{ position: 2, move: skip }]);
    assert.deepEqual(mustAct(match), [3]);
  });

  test("T15 the engine responds for an away player in the same way", () => {
    const given = [
      { ...withGuess([5, 6]), randomState: AlwaysLowest },
      { ...withGuess([5, 6]), randomState: AlwaysHighest },
      withGuess([7, 9]),
    ];
    for (const match of given) {
      const outOfTime = runOutOfTime(Together, match, P);
      assert.deepEqual(playForAway(Together, match, P), outOfTime);
    }
  });

  test("T13 the same match gives the same response, and the same next random state", () => {
    const given = { ...withGuess([5, 6]), randomState: stateOfSeed(5) };
    const first = runOutOfTime(Together, given, P);
    const second = runOutOfTime(Together, given, P);
    assert.equal(guessOutcomeOf(entryAt(first.playedTurns, 0)).shownItem, 6);
    assert.deepEqual(second, first);
    assert.notDeepEqual(first.randomState, stateOfSeed(5));
    assert.deepEqual(given.randomState, stateOfSeed(5));
  });
});

describe("when a main action was waiting", () => {
  const waiting = (): WaitingMatch => ({
    ...startMatch(3, mainActions, AlwaysLowest),
    waitingGuess: [7, 9],
  });

  test("T11 after the sub turn, the waiting guess is played at once", () => {
    const match = submit(Waiting, withGuess([5, 6], waiting()), [2, show(5)]);
    assert.equal(match.playedTurns.length, 1);
    assert.deepEqual(match.subTurn?.mainMove, [7, 9]);
    assert.deepEqual(mustAct(match, Waiting), [3]);
  });

  test("T12 when the time runs out, the waiting guess is played", () => {
    const match = runOutOfTime(Waiting, waiting(), P);
    assert.deepEqual(match.subTurn?.mainMove, [7, 9]);
    assert.deepEqual(mustAct(match, Waiting), [3]);
  });
});

describe("time limits", () => {
  const limits = createTimeLimits(30, 10);

  test("L1 a response has the limit of the main turn by default", () => {
    assert.deepEqual(createTimeLimits(30), { mainTurn: 30, response: 30 });
  });

  test("L2 each limit can be given", () => {
    assert.deepEqual(limits, { mainTurn: 30, response: 10 });
  });

  test("L3 with no limits there is no time limit", () => {
    assert.deepEqual(createTimeLimits(), { mainTurn: null, response: null });
  });

  test("L4 without a sub turn, the limit of the main turn", () => {
    assert.equal(currentTimeLimit(together(), limits), 30);
  });

  test("L5 with an open sub turn, the limit of a response", () => {
    assert.equal(currentTimeLimit(withGuess([5, 6]), limits), 10);
  });
});

describe("invalid input", () => {
  const notToAct = (error: unknown) =>
    error instanceof InvalidActor &&
    error.reason === "this player does not have to act now";

  test("I1 a player cannot act twice", () => {
    const match = submit(Together, together(), [2, "a"]);
    assert.throws(() => submit(Together, match, [2, "b"]), notToAct);
    assert.deepEqual(keptIn(match).moves, [{ position: 2, move: "a" }]);
  });

  test("I2 a player who is not in the match cannot act", () => {
    const match = together();
    assert.throws(() => submit(Together, match, [4, "a"]), notToAct);
    assert.deepEqual(mustAct(match), [1, 2, 3]);
  });

  test("I3 after an invalid move the player can try again", () => {
    const match = together();
    assert.throws(() => submit(Together, match, [2, "bad"]), InvalidMove);
    assert.deepEqual(mustAct(match), [1, 2, 3]);
    assert.deepEqual(mustAct(submit(Together, match, [2, "a"])), [1, 3]);
  });

  test("I4 nobody must act once the match is over", () => {
    const over = matchWithStatus(together(), 3, PlayerStatus.Winner);
    assert.throws(() => submit(Together, over, [1, "a"]), notToAct);
  });

  test("I5 while the sub turn is open, the main turn waits", () => {
    const match = withGuess([5, 6]);
    assert.throws(() => submit(Together, match, [1, "a"]), notToAct);
    assert.deepEqual(mustAct(match), [2]);
  });
});

describe("precondition failures", () => {
  test("P1 nobody can lose a turn when nobody must act", () => {
    const over = matchWithStatus(together(), 3, PlayerStatus.Winner);
    for (const playLostTurn of [runOutOfTime, playForAway]) {
      assert.throws(() => playLostTurn(Together, over, P), /nobody must act/);
    }
  });
});

describe("the error contract", () => {
  test("InvalidActor is an InvalidMove that gives its reason", () => {
    const error = new InvalidActor(
      "this player does not have to act now",
      4,
      [1],
    );
    assert.ok(error instanceof InvalidMove);
    assert.equal(typeof error.reason, "string");
    assert.equal(error.name, "InvalidActor");
  });
});
