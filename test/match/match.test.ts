// Cases O, F, W, V, U and P: prototype/deliverable5/interaction4/match
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { changeable, changeableRecord } from "../support/changeable.ts";
import type { MainActionKind } from "../../src/action/action.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction, Hidden } from "../../src/action/guess.ts";
import { GuessingResponseAction } from "../../src/action/guessing-response.ts";
import { startMainAction } from "../../src/action/action.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import {
  Away,
  OutOfTime,
  RemainingPlayersOutcome,
  availableMainActions,
  drawPositions,
  isMatchOver,
  matchSeenBy,
  matchWithPlayedTurn,
  matchWithStatus,
  outcomeForRemainingPlayers,
  startMatch,
} from "../../src/match/match.ts";
import {
  partitionOf,
  tenItems,
  threePlayerPartition,
} from "../support/partitions.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  manyCalls,
  stateOfSeed,
} from "../support/random-states.ts";
import { copyOf } from "../../src/shared/copy.ts";
import {
  answerOf,
  guessOf,
  submitAll,
  withRandomState,
  unchangedBy,
} from "../support/matches.ts";
import { show, skip } from "../support/player-sets.ts";
import { playForAway, runOutOfTime } from "../../src/turn/turn.ts";
import { SequentialMainTurn } from "../../src/turn/sequential-main-turn.ts";
import { playMainAction, playSubTurnMove } from "../../src/turn/main-turn.ts";
import { Ask } from "../support/made-up-actions.ts";
import type { MatchState, Player } from "../../src/match/match.ts";

const { Active, Eliminated, Winner } = PlayerStatus;
const P = threePlayerPartition;
const mainActions = [GuessAction, FinalAnswerAction];

const newMatch = (playerCount = 3) =>
  startMatch(playerCount, mainActions, AlwaysLowest);
const statusesOf = (match: MatchState) =>
  match.players.map((player: Player) => player.status);

describe("positions", () => {
  test("O1 AlwaysLowest keeps the order in which the players joined", () => {
    assert.deepEqual(drawPositions(3, AlwaysLowest).chosen, [1, 2, 3]);
  });

  test("O2 AlwaysHighest gives the first player position 3", () => {
    assert.deepEqual(drawPositions(3, AlwaysHighest).chosen, [3, 1, 2]);
  });

  test("O3 the smallest match", () => {
    assert.deepEqual(drawPositions(2, AlwaysHighest).chosen, [2, 1]);
  });

  test("O4 nobody is more likely to play first", () => {
    const { chosen } = manyCalls(3000, (state) => drawPositions(3, state));
    const firsts = [0, 1, 2].map(
      (player) =>
        chosen.filter((positions) => positions.indexOf(1) === player).length,
    );
    assert.ok(
      firsts.every((times) => times >= 800),
      String(firsts),
    );
  });
});

describe("the match", () => {
  test("F1 a new match has every player active and position 1 to play", () => {
    const match = newMatch();
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.equal(match.currentPosition, 1);
    assert.deepEqual(match.playedTurns, []);
    assert.equal(match.subTurn, null);
    assert.equal(isMatchOver(match), false);
    assert.deepEqual(match.mainActions, mainActions);
    const state = stateOfSeed(5);
    assert.deepEqual(startMatch(3, mainActions, state).randomState, state);
  });

  test("F9 only that player gets the status", () => {
    const match = matchWithStatus(newMatch(), 2, Eliminated);
    assert.deepEqual(statusesOf(match), [Active, Eliminated, Active]);
    assert.equal(isMatchOver(match), false);
  });

  test("F10 a Winner ends the match", () => {
    const match = matchWithStatus(newMatch(), 3, Winner);
    assert.deepEqual(statusesOf(match), [Active, Active, Winner]);
    assert.equal(isMatchOver(match), true);
  });

  test("F11 a finished turn is kept, as the turn of the current player", () => {
    const first = matchWithPlayedTurn(newMatch(), null, null, OutOfTime);
    const match = { ...first, currentPosition: 2 };
    const action = startMainAction(FinalAnswerAction, 2, false);
    const after = matchWithPlayedTurn(match, action, [1, 3], "Lost");
    assert.equal(after.playedTurns.length, 2);
    assert.deepEqual(after.playedTurns[1], {
      position: 2,
      action,
      move: [1, 3],
      outcome: "Lost",
    });
  });

  test("F12 the main actions of the match are available", () => {
    assert.deepEqual(availableMainActions(newMatch()), mainActions);
    const onlyFinalAnswer = startMatch(3, [FinalAnswerAction], AlwaysLowest);
    assert.deepEqual(availableMainActions(onlyFinalAnswer), [
      FinalAnswerAction,
    ]);
  });

  test("W3 the only player remaining wins", () => {
    assert.equal(outcomeForRemainingPlayers(1), RemainingPlayersOutcome.Won);
  });

  test("W4 two players remaining are undecided", () => {
    assert.equal(
      outcomeForRemainingPlayers(2),
      RemainingPlayersOutcome.Undecided,
    );
  });
});

describe("who knows what", () => {
  test("V1 a new match shows only the viewer's own set", () => {
    assert.deepEqual(matchSeenBy(newMatch(), P, 1), {
      position: 1,
      playerSet: [3, 4],
      globalItemSet: tenItems,
      finalAnswerSetSize: 2,
      players: newMatch().players,
      currentPosition: 1,
      mainActions,
      subTurn: null,
      allowedMoves: null,
      playedTurns: [],
      finalAnswerSet: Hidden,
    });
  });

  const views = (match: MatchState, partition = P) =>
    [1, 2, 3].map((viewer) => matchSeenBy(match, partition, viewer));
  const played = (...moves: readonly unknown[]) =>
    submitAll(newMatch(), P, ...moves);

  test("V2 the shown item is hidden from the others", () => {
    const match = played(guessOf([7, 9]), skip, show(7));
    const turns = views(match).map((view) => entryAt(view.playedTurns, 0));
    assert.deepEqual(
      turns.map((turn) => guessOutcomeOf(turn).shownItem),
      [7, Hidden, 7],
    );
    for (const turn of turns) {
      assert.equal(turn.position, 1);
      assert.deepEqual(turn.move, [7, 9]);
      assert.deepEqual(guessOutcomeOf(turn).skippedBy, [2]);
      assert.equal(guessOutcomeOf(turn).shownBy, 3);
    }
  });

  test("V3 everyone sees a lost answer, not the Final Answer Set", () => {
    for (const view of views(played(answerOf([1, 3])))) {
      assert.deepEqual(view.playedTurns[0]?.move, [1, 3]);
      assert.equal(view.playedTurns[0]?.outcome, "Lost");
      assert.equal(view.players[0]?.status, Eliminated);
      assert.equal(view.finalAnswerSet, Hidden);
    }
  });

  test("V4 a correct answer reveals the Final Answer Set", () => {
    for (const view of views(played(answerOf([1, 2])))) {
      assert.deepEqual(view.finalAnswerSet, [1, 2]);
    }
  });

  test("V5 the last player winning reveals it too", () => {
    const match = played(answerOf([1, 3]), answerOf([1, 4]));
    assert.equal(match.players[2]?.status, Winner);
    for (const view of views(match)) {
      assert.deepEqual(view.finalAnswerSet, [1, 2]);
    }
  });

  test("V6 a view does not tell apart what the viewer cannot know", () => {
    const other = partitionOf(tenItems, [1, 9], [3, 4], [5, 6], [7, 10]);
    const [first, second] = [P, other].map((partition) => {
      const match = submitAll(newMatch(), partition, guessOf([5, 7]), show(5));
      return matchSeenBy(match, partition, 1);
    });
    assert.deepEqual(first, second);
  });

  test("V7 a player only gets copies", () => {
    const match = played(guessOf([5, 7]), show(5));
    const before = copyOf(match);
    const view = matchSeenBy(match, P, 1);
    const turn = entryAt(view.playedTurns, 0);
    assert.ok(Array.isArray(turn.move));
    assert.ok(turn.action !== null);
    changeableRecord(entryAt(view.players, 0)).status = Winner;
    turn.move.push(1);
    changeableRecord(turn.action).actorPosition = 3;
    changeable(guessOutcomeOf(turn).skippedBy).push(9);
    changeable(view.playerSet).push(1);
    changeable(view.globalItemSet).push(11);
    assert.deepEqual(match, before);
    assert.deepEqual(matchSeenBy(match, P, 1).playerSet, [3, 4]);
  });

  test("V8 everyone sees a lost turn", () => {
    const lost = runOutOfTime(SequentialMainTurn, newMatch(), P);
    const match = submitAll(lost, P, guessOf([7, 9]), show(7));
    const seen = views(match);
    for (const view of seen) {
      assert.deepEqual(view.playedTurns[0], {
        position: 1,
        action: null,
        move: null,
        outcome: OutOfTime,
      });
    }
    assert.deepEqual(
      seen.map(
        (view) => guessOutcomeOf(entryAt(view.playedTurns, 1)).shownItem,
      ),
      [Hidden, 7, 7],
    );
  });

  test("V20 everyone sees that a player was away", () => {
    for (const view of views(playForAway(SequentialMainTurn, newMatch(), P))) {
      assert.deepEqual(view.playedTurns, [
        { position: 1, action: null, move: null, outcome: Away },
      ]);
    }
  });

  test("V9 the kind of a made-up action decides what each player sees", () => {
    const Secret: MainActionKind = Object.freeze({
      ...Ask,
      requires: null,
      outcomeSeenBy: (outcome: unknown, viewer: number) =>
        viewer === 1 ? outcome : Hidden,
    });
    const action = { kind: Secret, actorPosition: 1 };
    const match = matchWithPlayedTurn(newMatch(), action, "x", "secret");
    const seen = [1, 2, 3].map(
      (viewer) => matchSeenBy(match, P, viewer).playedTurns[0]?.outcome,
    );
    assert.deepEqual(seen, ["secret", Hidden, Hidden]);
  });
});

describe("while the others respond", () => {
  const views = (match: MatchState) =>
    [1, 2, 3].map((viewer) => matchSeenBy(match, P, viewer));
  const guessed = () => submitAll(newMatch(), P, guessOf([7, 9]));

  test("V10 everyone sees the available main actions, and no sub turn", () => {
    for (const view of views(newMatch())) {
      assert.deepEqual(view.mainActions, mainActions);
      assert.equal(view.subTurn, null);
    }
  });

  test("V11 everyone sees the guess, who made it, and who must act", () => {
    for (const view of views(guessed())) {
      assert.deepEqual(view.subTurn, {
        mainAction: startMainAction(GuessAction, 1, false),
        mainMove: [7, 9],
        actedPositions: [],
        currentActor: 2,
      });
    }
  });

  test("V12 who has acted is seen, but not what they responded", () => {
    const match = submitAll(guessed(), P, skip);
    for (const view of views(match)) {
      assert.deepEqual(view.subTurn?.actedPositions, [2]);
      assert.equal(view.subTurn?.currentActor, 3);
      assert.equal(JSON.stringify(view).includes('"Skip"'), false);
    }
  });

  test("V13 once an item is shown, no sub turn is open", () => {
    const match = submitAll(guessed(), P, skip, show(7));
    for (const view of views(match)) {
      assert.equal(view.subTurn, null);
      assert.equal(guessOutcomeOf(entryAt(view.playedTurns, 0)).shownBy, 3);
    }
  });

  test("V14 the move in the sub turn of a made-up action is in no view", () => {
    const asked = playMainAction(
      startMatch(3, [Ask], AlwaysLowest),
      P,
      { kind: Ask, move: "m" },
      [2, 3, 1],
    );
    const match = playSubTurnMove(asked, P, "b");
    for (const view of views(match)) {
      assert.deepEqual(view.subTurn?.actedPositions, [2]);
      // 3 must act, so `b` is among their allowed moves: only the moves made are checked.
      const { allowedMoves, ...seen } = view;
      assert.equal(JSON.stringify(seen).includes('"b"'), false);
      assert.equal(allowedMoves === null, view.position !== 3);
    }
  });

  const allowedOf = (match: MatchState) =>
    views(match).map((view) => view.allowedMoves);

  test("V15 only the player who must act sees their allowed moves", () => {
    assert.deepEqual(allowedOf(guessed()), [null, [skip], null]);
  });

  test("V16 3 may show either item of the guess that they hold", () => {
    const match = submitAll(newMatch(), P, guessOf([7, 8]), skip);
    assert.deepEqual(allowedOf(match), [null, null, [show(7), show(8)]]);
  });

  test("V17 nobody sees allowed moves when no sub turn is open", () => {
    const shown = submitAll(guessed(), P, skip, show(7));
    for (const match of [newMatch(), shown]) {
      assert.deepEqual(allowedOf(match), [null, null, null]);
    }
  });

  test("V18 the open sub turn in a view is a copy too", () => {
    const match = guessed();
    const before = copyOf(match);
    const view = matchSeenBy(match, P, 2);
    assert.ok(view.subTurn !== null && view.allowedMoves !== null);
    assert.ok(Array.isArray(view.subTurn.mainMove));
    changeableRecord(view.subTurn.mainAction).actorPosition = 9;
    view.subTurn.mainMove.push(1);
    changeable(view.allowedMoves).push(show(1));
    assert.deepEqual(match, before);
  });

  test("V19 the random state is in no view, not even when the match is over", () => {
    const given = withRandomState(newMatch(), stateOfSeed(123456789));
    const respondedTo = submitAll(given, P, guessOf([7, 9]));
    const over = submitAll(given, P, answerOf([1, 2]));
    for (const match of [given, respondedTo, over]) {
      for (const view of views(match)) {
        const seen = JSON.stringify(view);
        assert.ok(!seen.includes("123456789"), seen);
        assert.ok(!seen.includes("randomState"), seen);
        assert.ok(!seen.includes("counter"), seen);
      }
    }
    assert.equal(isMatchOver(over), true);
  });
});

describe("the match passed in stays as it was", () => {
  test("U8 matchWithStatus gives a new match", () => {
    const match = newMatch();
    const after = unchangedBy(match, (given) =>
      matchWithStatus(given, 2, Eliminated),
    );
    assert.deepEqual(statusesOf(after), [Active, Eliminated, Active]);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
  });

  test("U9 matchWithPlayedTurn gives a new match", () => {
    const match = newMatch();
    const after = unchangedBy(match, (given) =>
      matchWithPlayedTurn(given, null, null, OutOfTime),
    );
    assert.deepEqual(after.playedTurns, [
      { position: 1, action: null, move: null, outcome: OutOfTime },
    ]);
    assert.deepEqual(match.playedTurns, []);
  });
});

describe("precondition failures", () => {
  test("P1 a match needs at least 2 players", () => {
    assert.throws(
      () => startMatch(1, mainActions, AlwaysLowest),
      /at least 2 players/,
    );
  });

  test("P3 zero players remain", () => {
    assert.throws(
      () => outcomeForRemainingPlayers(0),
      /remaining count must be at least 1/,
    );
  });

  test("P12 only a player with a Player Set can look", () => {
    const noPlayerSets = partitionOf(tenItems, [1, 2]);
    assert.throws(() => matchSeenBy(newMatch(), noPlayerSets, 1), {
      message: /no Player Set/,
    });
  });

  test("P15 positions need at least 2 players", () => {
    assert.throws(() => drawPositions(1, AlwaysLowest), /at least 2 players/);
  });

  test("P16 a match needs a main action", () => {
    assert.throws(
      () => startMatch(3, [], AlwaysLowest),
      /at least one main action/,
    );
  });

  test("P17 a chained action is not a main action", () => {
    assert.throws(
      // @ts-expect-error -- the types refuse it too, but a client may not have a compiler
      () => startMatch(3, [GuessingResponseAction], AlwaysLowest),
      /every main action must have origin Main/,
    );
  });
});
