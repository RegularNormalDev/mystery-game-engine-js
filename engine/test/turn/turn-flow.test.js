// Main turns, cases F, M, V, U, I and P: prototype/deliverable4/interaction1/turn/turn-flow
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FinalAnswerAction,
  InvalidFinalAnswer,
} from "../../src/action/final-answer/final-answer.js";
import {
  GuessAction,
  Hidden,
  InvalidGuess,
} from "../../src/action/guess/guess.js";
import {
  GuessingResponseAction,
  InvalidResponse,
} from "../../src/action/guessing-response/guessing-response.js";
import { startMainAction } from "../../src/action/action.js";
import { pickRandomItems } from "../../src/shared/randomness.js";
import {
  currentResponder,
  startGuessingResponseRound,
} from "../../src/turn/sub-turn.js";
import {
  InvalidMainAction,
  PlayerStatus,
  advanceTurn,
  continueGuessTurn,
  currentPlayer,
  isMatchOver,
  matchSeenBy,
  playFinalAnswerTurn,
  playMainAction,
  respondToGuess,
  startGuessTurn,
  startMatch,
} from "../../src/turn/turn-flow.js";
import { guessTurn, guessTurns } from "../support/matches.js";
import { partitionOf, tenItems } from "../support/partitions.js";
import { show, skip } from "../support/player-sets.js";

const { Active, Eliminated, Winner } = PlayerStatus;
const P = partitionOf(tenItems, [1, 2], [3, 4], [5, 6], [7, 8]);
const correct = [2, 1];
const incorrect = [1, 3];
const lowest = (low) => low;
const highest = (low, high) => high;

const statusesOf = (match) => match.players.map((player) => player.status);
const current = (match) => currentPlayer(match).position;

function answer(match, move, partition = P) {
  return playMainAction(
    match,
    partition,
    { kind: FinalAnswerAction, move },
    lowest,
  );
}

function guess(match, move, randomInteger = lowest) {
  const chosen = { kind: GuessAction, move };
  return playMainAction(match, P, chosen, randomInteger);
}

const respond = (match, response) => respondToGuess(match, P, response, lowest);

function withEliminated(playerCount, ...positions) {
  const match = startMatch(playerCount);
  for (const position of positions) {
    match.players[position - 1].status = Eliminated;
  }
  return match;
}

const views = (match) =>
  [1, 2, 3].map((position) => matchSeenBy(match, P, position));

describe("turns with a Final Answer", () => {
  test("F1 a new match has every player active and position 1 current", () => {
    const match = startMatch(3);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.equal(current(match), 1);
  });

  test("F2 a correct answer makes the only winner and ends the match", () => {
    const match = answer(startMatch(3), correct);
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
    assert.equal(isMatchOver(match), true);
  });

  test("F3 an incorrect answer eliminates and passes the turn", () => {
    const match = answer(startMatch(3), incorrect);
    assert.equal(match.players[0].status, Eliminated);
    assert.equal(current(match), 2);
  });

  test("F4 advanceTurn skips eliminated players and keeps the order", () => {
    const match = withEliminated(3, 1);
    match.currentPosition = 2;
    const next = advanceTurn(match);
    assert.equal(current(next), 3);
    assert.equal(current(advanceTurn(next)), 2);
  });

  test("F5 the last position wins without being asked", () => {
    const afterFirst = answer(startMatch(3), incorrect);
    const match = answer(afterFirst, pickRandomItems([1, 3, 9], 2, lowest));
    assert.deepEqual(statusesOf(match), [Eliminated, Eliminated, Winner]);
    assert.equal(isMatchOver(match), true);
  });

  test("F6 with 2 players, one incorrect answer makes the other win", () => {
    const match = answer(startMatch(2), incorrect);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner]);
  });

  test("F7 with 2 players, a correct answer leaves the other active", () => {
    const match = answer(startMatch(2), correct);
    assert.deepEqual(statusesOf(match), [Winner, Active]);
  });

  test("F8 a correct second answer makes the only winner", () => {
    const match = answer(answer(startMatch(3), incorrect), correct);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner, Active]);
  });
});

describe("turns with a guess", () => {
  test("M1 a guess starts a sub turn and the main turn waits", () => {
    const match = guess(startMatch(3), [5, 7]);
    assert.equal(currentResponder(match.subTurn), 2);
    assert.equal(current(match), 1);
  });

  test("M2 once shown, the turn passes and is kept", () => {
    const match = respond(guess(startMatch(3), [5, 7]), show(5));
    assert.equal(match.subTurn, null);
    assert.equal(current(match), 2);
    assert.equal(match.playedTurns[0].outcome.shownItem, 5);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
  });

  test("M3 guessing the Final Answer Set wins nothing", () => {
    const match = respond(respond(guess(startMatch(3), [1, 2]), skip), skip);
    assert.equal(match.playedTurns[0].outcome.shownBy, null);
    assert.equal(isMatchOver(match), false);
    assert.equal(current(match), 2);
  });

  test("M4 the turns go around", () => {
    const match = guessTurns(startMatch(3), P, [9, 10], 3);
    assert.equal(current(match), 1);
    assert.equal(match.playedTurns.length, 3);
  });

  test("M5 the engine responds for an eliminated player", () => {
    const match = guess(withEliminated(3, 2), [5, 9]);
    assert.equal(match.subTurn, null);
    assert.equal(match.playedTurns[0].outcome.shownItem, 5);
    assert.equal(current(match), 3);
  });

  test("M6 after an engine skip, the next player is asked", () => {
    const match = guess(withEliminated(3, 2), [7, 9]);
    assert.equal(currentResponder(match.subTurn), 3);
  });

  test("M7 the engine also responds after a player", () => {
    const match = respond(guess(withEliminated(3, 3), [7, 9]), skip);
    assert.equal(match.playedTurns[0].outcome.shownBy, 3);
    assert.equal(match.playedTurns[0].outcome.shownItem, 7);
    assert.equal(current(match), 2);
  });

  test("M8 the engine picks at random", () => {
    const shown = [lowest, highest].map(
      (randomInteger) =>
        guess(withEliminated(3, 2), [5, 6], randomInteger).playedTurns[0]
          .outcome.shownItem,
    );
    assert.deepEqual(shown, [5, 6]);
  });

  test("M9 eliminated players are asked too", () => {
    const partition = partitionOf(
      tenItems,
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
      [9, 10],
    );
    const given = withEliminated(4, 1, 2);
    given.currentPosition = 3;
    const asked = startGuessTurn(given, partition, [5, 1], lowest);
    const match = respondToGuess(asked, partition, skip, lowest);
    const [turn] = match.playedTurns;
    assert.deepEqual(turn.outcome.skippedBy, [4, 1]);
    assert.equal(turn.outcome.shownBy, 2);
    assert.equal(turn.outcome.shownItem, 5);
    assert.equal(current(match), 4);
  });
});

describe("both main actions in one match", () => {
  function eliminatedAfterAGuess() {
    const match = guessTurn(startMatch(3), P, [9, 10]);
    return answer(match, incorrect);
  }

  test("M10 an incorrect answer ends that turn", () => {
    const match = eliminatedAfterAGuess();
    assert.equal(match.players[1].status, Eliminated);
    assert.equal(current(match), 3);
    assert.doesNotThrow(() => guessTurn(eliminatedAfterAGuess(), P, [9, 10]));
    assert.doesNotThrow(() => answer(eliminatedAfterAGuess(), correct));
  });

  test("M11 eliminated players are skipped", () => {
    const match = guessTurns(eliminatedAfterAGuess(), P, [9, 10], 2);
    assert.equal(current(match), 3);
  });

  test("M12 after the last position comes the first", () => {
    const match = answer(guessTurns(startMatch(3), P, [9, 10], 2), incorrect);
    assert.equal(match.players[2].status, Eliminated);
    assert.equal(current(match), 1);
  });

  test("M13 a match can be won after many turns", () => {
    const match = answer(guessTurns(startMatch(3), P, [9, 10], 6), [1, 2]);
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
    assert.equal(match.playedTurns.length, 7);
  });

  test("M14 in the smallest game the other wins at once", () => {
    const smallest = partitionOf([1, 2, 3], [1], [2], [3]);
    const match = answer(
      guessTurns(startMatch(2), smallest, [1], 2),
      [3],
      smallest,
    );
    assert.deepEqual(statusesOf(match), [Eliminated, Winner]);
  });

  test("M15 there is no limit of turns", () => {
    const match = guessTurns(startMatch(3), P, [9, 10], 300);
    assert.equal(isMatchOver(match), false);
    assert.equal(match.playedTurns.length, 300);
  });
});

describe("who knows what", () => {
  test("V1 a new match shows only the viewer's own set", () => {
    assert.deepEqual(matchSeenBy(startMatch(3), P, 1), {
      position: 1,
      playerSet: [3, 4],
      globalItemSet: tenItems,
      finalAnswerSetSize: 2,
      players: startMatch(3).players,
      currentPosition: 1,
      playedTurns: [],
      finalAnswerSet: Hidden,
    });
  });

  test("V2 the shown item is hidden from the others", () => {
    const match = respond(respond(guess(startMatch(3), [7, 9]), skip), show(7));
    const turns = views(match).map((view) => view.playedTurns[0]);
    assert.deepEqual(
      turns.map((turn) => turn.outcome.shownItem),
      [7, Hidden, 7],
    );
    for (const turn of turns) {
      assert.equal(turn.action.actorPosition, 1);
      assert.deepEqual(turn.move, [7, 9]);
      assert.deepEqual(turn.outcome.skippedBy, [2]);
      assert.equal(turn.outcome.shownBy, 3);
    }
  });

  test("V3 everyone sees a lost answer, not the Final Answer Set", () => {
    const match = answer(startMatch(3), incorrect);
    for (const view of views(match)) {
      assert.deepEqual(view.playedTurns[0].move, incorrect);
      assert.equal(view.playedTurns[0].outcome, "Lost");
      assert.equal(view.players[0].status, Eliminated);
      assert.equal(view.finalAnswerSet, Hidden);
    }
  });

  test("V4 a correct answer reveals the Final Answer Set", () => {
    for (const view of views(answer(startMatch(3), [1, 2]))) {
      assert.deepEqual(view.finalAnswerSet, [1, 2]);
    }
  });

  test("V5 the last player winning reveals it too", () => {
    const match = answer(answer(startMatch(3), incorrect), incorrect);
    for (const view of views(match)) {
      assert.deepEqual(view.finalAnswerSet, [1, 2]);
    }
  });

  test("V6 a view does not tell apart what the viewer cannot know", () => {
    const other = partitionOf(tenItems, [1, 9], [3, 4], [5, 6], [7, 10]);
    const [first, second] = [P, other].map((partition) => {
      const match = guessTurn(startMatch(3), partition, [5, 7]);
      return matchSeenBy(match, partition, 1);
    });
    assert.deepEqual(first, second);
  });

  test("V7 a player only gets copies", () => {
    const match = guessTurn(startMatch(3), P, [5, 7]);
    const before = structuredClone(match);
    const view = matchSeenBy(match, P, 1);
    view.players[0].status = Winner;
    view.playedTurns[0].move.push(1);
    view.playedTurns[0].action.actorPosition = 3;
    view.playedTurns[0].outcome.skippedBy.push(9);
    view.playerSet.push(1);
    view.globalItemSet.push(11);
    assert.deepEqual(structuredClone(match), before);
    assert.deepEqual(matchSeenBy(match, P, 1).playerSet, [3, 4]);
  });
});

describe("the match passed in stays as it was", () => {
  /** Calls `move` on `match`, checks that `match` did not change, and returns the result. */
  function unchangedBy(match, move) {
    const before = structuredClone(match);
    const after = move(match);
    assert.deepEqual(match, before);
    return after;
  }

  test("U1 advanceTurn gives a new match", () => {
    const match = withEliminated(3, 1);
    match.currentPosition = 2;
    const after = unchangedBy(match, advanceTurn);
    assert.equal(current(after), 3);
    assert.equal(current(match), 2);
  });

  test("U2 a Final Answer gives a new match", () => {
    const match = startMatch(3);
    const after = unchangedBy(match, (given) =>
      playFinalAnswerTurn(given, P, incorrect),
    );
    assert.deepEqual(statusesOf(after), [Eliminated, Active, Active]);
    assert.equal(after.playedTurns.length, 1);
    assert.equal(current(after), 2);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.deepEqual(match.playedTurns, []);
    assert.equal(current(match), 1);
  });

  test("U3 a guess gives a new match", () => {
    const match = startMatch(3);
    const after = unchangedBy(match, (given) =>
      startGuessTurn(given, P, [5, 7], lowest),
    );
    assert.equal(currentResponder(after.subTurn), 2);
    assert.equal(match.subTurn, null);
  });

  test("U4 a response gives a new match", () => {
    const match = guess(startMatch(3), [7, 9]);
    const after = unchangedBy(match, (given) => respond(given, skip));
    assert.deepEqual(after.subTurn.responses, [
      { position: 2, response: skip },
    ]);
    assert.equal(currentResponder(after.subTurn), 3);
    assert.deepEqual(match.subTurn.responses, []);
    assert.equal(currentResponder(match.subTurn), 2);
  });

  test("U5 continueGuessTurn gives a new match", () => {
    const guessAction = startMainAction(GuessAction, 1, false);
    const match = withEliminated(3, 2);
    match.subTurn = startGuessingResponseRound(P, guessAction, [5, 9], 3);
    const after = unchangedBy(match, (given) =>
      continueGuessTurn(given, P, lowest),
    );
    assert.equal(after.playedTurns[0].outcome.shownItem, 5);
    assert.equal(after.subTurn, null);
    assert.equal(current(after), 3);
    assert.deepEqual(match.subTurn.responses, []);
    assert.deepEqual(match.playedTurns, []);
  });

  test("U6 a move can be tried without spoiling the match", () => {
    const match = startMatch(3);
    const guessed = unchangedBy(match, (given) => guess(given, [5, 7]));
    const answered = unchangedBy(match, (given) => answer(given, [1, 2]));
    assert.equal(currentResponder(guessed.subTurn), 2);
    assert.deepEqual(statusesOf(guessed), [Active, Active, Active]);
    assert.deepEqual(statusesOf(answered), [Winner, Active, Active]);
    assert.equal(answered.subTurn, null);
  });
});

describe("invalid input", () => {
  test("I1 an invalid answer changes nothing", () => {
    const match = startMatch(3);
    for (const move of [[], [1, 1], [1, 99], [1]]) {
      assert.throws(
        () => playFinalAnswerTurn(match, P, move),
        InvalidFinalAnswer,
      );
    }
    assert.deepEqual(match, startMatch(3));
  });

  test("I6 an invalid guess starts no sub turn", () => {
    const match = startMatch(3);
    assert.throws(() => guess(match, [5, 99]), InvalidGuess);
    assert.deepEqual(match, startMatch(3));
  });

  test("I7 an invalid response leaves the player asked", () => {
    const match = guess(startMatch(3), [5, 1]);
    assert.throws(() => respond(match, skip), InvalidResponse);
    assert.equal(currentResponder(match.subTurn), 2);
  });

  test("I8 a chained action cannot be picked", () => {
    const match = startMatch(3);
    const chosen = { kind: GuessingResponseAction, move: [5, 7] };
    assert.throws(
      () => playMainAction(match, P, chosen, lowest),
      (error) =>
        error instanceof InvalidMainAction &&
        error.reason === "a main action is a guess or a Final Answer",
    );
    assert.equal(current(match), 1);
  });
});

describe("precondition failures", () => {
  const over = () => answer(startMatch(3), correct);
  const alreadyOver = { message: /already over.*Winner/ };

  test("P1 a match needs at least 2 players", () => {
    assert.throws(() => startMatch(1), {
      message: /at least 2 players are needed.*got 1/,
    });
  });

  test("P2 no Final Answer once the match is over", () => {
    assert.throws(() => playFinalAnswerTurn(over(), P, correct), alreadyOver);
  });

  test("P9 no guess once the match is over", () => {
    assert.throws(() => startGuessTurn(over(), P, [5, 7], lowest), alreadyOver);
  });

  test("P10 the main turn waits for the responses", () => {
    const match = guess(startMatch(3), [5, 7]);
    const waits = { message: /main turn waits/ };
    assert.throws(() => answer(match, correct), waits);
    assert.throws(() => guess(match, [5, 7]), waits);
  });

  test("P11 nobody can respond without a guess", () => {
    assert.throws(() => respond(startMatch(3), skip), {
      message: /no guess to respond to/,
    });
  });

  test("P12 only a player with a Player Set can look", () => {
    const partition = partitionOf(tenItems, [1, 2]);
    assert.throws(() => matchSeenBy(startMatch(3), partition, 1), {
      message: /no Player Set/,
    });
  });
});
