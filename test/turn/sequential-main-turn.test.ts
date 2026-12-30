// Cases N, F, M, S, R, L, U, I and P: prototype/deliverable5/interaction3/turn/sequential-main-turn
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { entryAt } from "../../src/shared/entry-at.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { InvalidResponse } from "../../src/action/guessing-response.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import {
  isMatchOver,
  matchSeenBy,
  matchWithStatus,
  startMatch,
} from "../../src/match/match.ts";
import {
  SequentialMainTurn,
  advanceTurn,
  positionsAfter,
} from "../../src/turn/sequential-main-turn.ts";
import {
  InvalidActor,
  positionsToAct,
  runOutOfTime,
  playForAway,
  submitMove,
} from "../../src/turn/turn.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { threePlayerPartition } from "../support/partitions.ts";
import { AlwaysHighest, AlwaysLowest } from "../support/random-states.ts";
import { show, skip } from "../support/player-sets.ts";
import { copyOf } from "../../src/shared/copy.ts";
import type { Item } from "../../src/item/item-collection.ts";
import type { MatchState, Player } from "../../src/match/match.ts";

const { Active, Eliminated, Winner } = PlayerStatus;
const P = threePlayerPartition;

/** A match of 3 players where these positions are eliminated. */
function newMatch(...eliminated: readonly number[]) {
  return eliminated.reduce<MatchState>(
    (match, position) => matchWithStatus(match, position, Eliminated),
    startMatch(3, [GuessAction, FinalAnswerAction], AlwaysLowest),
  );
}

const mustAct = (match: MatchState) =>
  positionsToAct(SequentialMainTurn, match);
const current = (match: MatchState) => match.currentPosition;
const statusesOf = (match: MatchState) =>
  match.players.map((player: Player) => player.status);
const guessOf = (move: unknown) => ({ kind: GuessAction, move });
const answerOf = (move: unknown) => ({ kind: FinalAnswerAction, move });

/** The move of the player who must act now. */
function submit(match: MatchState, move: unknown) {
  const position = entryAt(mustAct(match), 0);
  return submitMove(SequentialMainTurn, match, P, position, move);
}

/** The move of this player, whether or not they must act. */
function submitAs(match: MatchState, position: number, move: unknown) {
  return submitMove(SequentialMainTurn, match, P, position, move);
}

/** The time of whoever must act runs out, this many times. */
function timeRunsOut(match: MatchState, times = 1) {
  let after = match;
  for (let time = 0; time < times; time += 1) {
    after = runOutOfTime(SequentialMainTurn, after, P);
  }
  return after;
}

/** The current player guesses [9, 10], and everyone skips. */
function guessTurns(match: MatchState, turns = 1) {
  let after = match;
  for (let turn = 0; turn < turns; turn += 1) {
    after = submit(after, guessOf([9, 10]));
    while (after.subTurn !== null) {
      after = submit(after, skip);
    }
  }
  return after;
}

describe("turn order", () => {
  test("N1 it goes around once and ends with the same position", () => {
    assert.deepEqual(positionsAfter(1, 4), [2, 3, 4, 1]);
    assert.deepEqual(positionsAfter(2, 4), [3, 4, 1, 2]);
    assert.deepEqual(positionsAfter(4, 4), [1, 2, 3, 4]);
  });

  test("N2 the smallest match", () => {
    assert.deepEqual(positionsAfter(1, 2), [2, 1]);
  });

  test("F4 advanceTurn skips eliminated players and keeps the order", () => {
    const match = { ...newMatch(1), currentPosition: 2 };
    assert.equal(current(advanceTurn(match)), 3);
  });

  test("M4 the turns go around", () => {
    assert.equal(current(guessTurns(newMatch(), 3)), 1);
  });

  const afterM10 = () => submit(guessTurns(newMatch()), answerOf([1, 3]));

  test("M10 an incorrect answer ends that turn", () => {
    const match = afterM10();
    assert.equal(match.players[1]?.status, Eliminated);
    assert.deepEqual(mustAct(match), [3]);
    assert.doesNotThrow(() => submit(match, guessOf([9, 10])));
    assert.doesNotThrow(() => submit(match, answerOf([1, 2])));
  });

  test("M11 eliminated players are skipped", () => {
    assert.equal(current(guessTurns(afterM10(), 2)), 3);
  });

  test("M12 after the last position comes the first", () => {
    const match = submit(guessTurns(newMatch(), 2), answerOf([1, 3]));
    assert.equal(match.players[2]?.status, Eliminated);
    assert.equal(current(match), 1);
  });

  test("M13 a match can be won after many turns", () => {
    const match = submit(guessTurns(newMatch(), 6), answerOf([1, 2]));
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
    assert.equal(match.playedTurns.length, 7);
  });

  test("M15 there is no limit of turns", () => {
    assert.equal(isMatchOver(guessTurns(newMatch(), 300)), false);
  });

  test("M19 when everyone answers on their first turn, nobody has a second", () => {
    const match = submit(
      submit(newMatch(), answerOf([1, 3])),
      answerOf([1, 4]),
    );
    assert.deepEqual(statusesOf(match), [Eliminated, Eliminated, Winner]);
    assert.equal(match.playedTurns.length, 2);
  });
});

describe("moves", () => {
  const s2 = () => submit(newMatch(), guessOf([7, 9]));

  test("S1 position 1 must act", () => {
    assert.deepEqual(mustAct(newMatch()), [1]);
  });

  test("S2 after a guess, the sub turn", () => {
    assert.deepEqual(mustAct(s2()), [2]);
  });

  test("S3 after a skip, the next player", () => {
    assert.deepEqual(mustAct(submit(s2(), skip)), [3]);
  });

  test("S4 after a shown item, the main turn of the next player", () => {
    assert.deepEqual(mustAct(submit(submit(s2(), skip), show(7))), [2]);
  });

  test("S5 the engine responds for an eliminated player", () => {
    assert.deepEqual(mustAct(submit(newMatch(2), guessOf([7, 9]))), [3]);
  });

  test("S6 after an incorrect answer, the next player", () => {
    assert.deepEqual(mustAct(submit(newMatch(), answerOf([1, 3]))), [2]);
  });

  test("S7 after a correct answer, nobody", () => {
    assert.deepEqual(mustAct(submit(newMatch(), answerOf([1, 2]))), []);
  });

  test("S8 the responses start after the guesser", () => {
    const match = submit(guessTurns(newMatch()), guessOf([7, 1]));
    assert.deepEqual(mustAct(match), [3]);
    assert.deepEqual(
      match.subTurn?.required.map((action) => action.actorPosition),
      [3, 1],
    );
  });
});

/** Position 1 lost their turn: the turns go around, and they win. */
function assertCanStillWin(afterLostTurn: MatchState): void {
  const again = guessTurns(afterLostTurn, 2);
  assert.deepEqual(mustAct(again), [1]);
  assert.equal(submit(again, answerOf([1, 2])).players[0]?.status, Winner);
}

describe("when the time runs out", () => {
  const guessed = (guess: readonly Item[]) =>
    submit(newMatch(), guessOf(guess));

  test("R1 the player loses that turn, and nothing else", () => {
    const match = timeRunsOut(newMatch());
    assert.deepEqual(mustAct(match), [2]);
    assert.equal(match.playedTurns[0]?.position, 1);
    assert.equal(match.players[0]?.status, Active);
  });

  test("L2 eliminated players are skipped", () => {
    assert.equal(current(timeRunsOut(newMatch(2))), 3);
  });

  test("L3 after the last position comes the first", () => {
    const match = { ...newMatch(), currentPosition: 3 };
    assert.equal(current(timeRunsOut(match)), 1);
  });

  test("L4 a lost turn counts as a turn", () => {
    const match = submit(timeRunsOut(newMatch()), answerOf([1, 2]));
    assert.equal(match.players[1]?.status, Winner);
    assert.equal(match.playedTurns.length, 2);
  });

  test("R2 in a response, the engine shows a guessed item at random", () => {
    const shown = [AlwaysLowest, AlwaysHighest].map((randomState) => {
      const match = timeRunsOut({ ...guessed([5, 6]), randomState });
      return guessOutcomeOf(entryAt(match.playedTurns, 0)).shownItem;
    });
    assert.deepEqual(shown, [5, 6]);
  });

  test("R3 the engine skips when the player has no guessed item", () => {
    const match = timeRunsOut(guessed([7, 9]));
    assert.deepEqual(match.subTurn?.moves, [{ position: 2, move: skip }]);
    assert.deepEqual(mustAct(match), [3]);
  });

  test("R4 when everyone's time runs out nothing is shown", () => {
    const match = timeRunsOut(guessed([9, 10]), 2);
    assert.equal(guessOutcomeOf(entryAt(match.playedTurns, 0)).shownBy, null);
    assert.deepEqual(mustAct(match), [2]);
  });

  test("R5 the others see an engine response like any other", () => {
    const byEngine = timeRunsOut(guessed([5, 9]));
    const byPlayer = submit(guessed([5, 9]), show(5));
    for (const viewer of [1, 2, 3]) {
      assert.deepEqual(
        matchSeenBy(byEngine, P, viewer),
        matchSeenBy(byPlayer, P, viewer),
      );
    }
  });

  test("R6 a match where nobody acts goes on", () => {
    const match = timeRunsOut(newMatch(), 300);
    assert.equal(isMatchOver(match), false);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.deepEqual(mustAct(match), [1]);
  });

  test("R7 losing a turn has no other effect", () => {
    assertCanStillWin(timeRunsOut(newMatch()));
  });
});

describe("when a player is away", () => {
  const playedForAway = (match: MatchState) =>
    playForAway(SequentialMainTurn, match, P);
  const guessShownByEngine = () =>
    playedForAway(submit(newMatch(), guessOf([5, 6])));
  const passed = { action: null, move: null, outcome: "Away" };

  test("A1 the player loses that turn, and nothing else", () => {
    const match = playedForAway(newMatch());
    assert.deepEqual(mustAct(match), [2]);
    assert.deepEqual(match.playedTurns, [{ position: 1, ...passed }]);
    assert.equal(match.players[0]?.status, Active);
  });

  test("A2 in a response, the engine shows a guessed item", () => {
    const match = guessShownByEngine();
    assert.equal(guessOutcomeOf(entryAt(match.playedTurns, 0)).shownItem, 5);
    assert.deepEqual(mustAct(match), [2]);
  });

  test("A3 and then their own main turn passes", () => {
    const match = playedForAway(guessShownByEngine());
    assert.deepEqual(mustAct(match), [3]);
    assert.equal(match.playedTurns.length, 2);
    assert.deepEqual(match.playedTurns[1], { position: 2, ...passed });
  });

  test("A4 having been away has no other effect", () => {
    assertCanStillWin(playedForAway(newMatch()));
  });
});

describe("the match passed in stays as it was", () => {
  test("U1 advanceTurn gives a new match", () => {
    const match = { ...newMatch(1), currentPosition: 2 };
    const before = copyOf(match);
    assert.equal(current(advanceTurn(match)), 3);
    assert.deepEqual(match, before);
  });
});

describe("invalid input", () => {
  const notToAct = (error: unknown) => error instanceof InvalidActor;
  const guessed57 = () => submit(newMatch(), guessOf([5, 7]));

  test("I1 only the current player can act", () => {
    const match = newMatch();
    assert.throws(() => submitAs(match, 2, guessOf([9, 10])), notToAct);
    assert.deepEqual(mustAct(match), [1]);
  });

  test("I2 while the others respond, only the one asked can act", () => {
    const match = guessed57();
    assert.throws(() => submitAs(match, 1, guessOf([9, 10])), notToAct);
    assert.throws(() => submitAs(match, 3, show(7)), notToAct);
    assert.deepEqual(mustAct(match), [2]);
  });

  test("I3 after an invalid response the player can try again", () => {
    const match = guessed57();
    assert.throws(() => submit(match, skip), InvalidResponse);
    assert.deepEqual(mustAct(match), [2]);
    assert.doesNotThrow(() => submit(match, show(5)));
  });

  test("I4 a response that comes too late is refused", () => {
    const match = timeRunsOut(submit(newMatch(), guessOf([7, 9])));
    assert.throws(() => submitAs(match, 2, skip), notToAct);
    assert.deepEqual(mustAct(match), [3]);
  });

  test("I5 an eliminated player does no main action", () => {
    const match = { ...newMatch(1), currentPosition: 2 };
    assert.throws(() => submitAs(match, 1, guessOf([9, 10])), notToAct);
    assert.deepEqual(mustAct(match), [2]);
  });

  test("I6 nobody acts once the match is over", () => {
    const over = submit(newMatch(), answerOf([1, 2]));
    for (const position of [1, 2, 3]) {
      assert.throws(() => submitAs(over, position, guessOf([9, 10])), notToAct);
    }
  });
});

describe("precondition failures", () => {
  test("P1 no time runs out once the match is over", () => {
    const over = submit(newMatch(), answerOf([1, 2]));
    assert.throws(() => timeRunsOut(over), /nobody must act/);
  });

  test("P3 there are at least 2 players", () => {
    assert.throws(() => positionsAfter(1, 1), /at least 2 players/);
  });

  test("P8 the position is one of the players", () => {
    assert.throws(() => positionsAfter(5, 4), /position must be in the match/);
  });
});
