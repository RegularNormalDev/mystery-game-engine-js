// Cases M, L, U, I and P: prototype/deliverable5/interaction4/turn/main-turn
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { unchangedBy } from "../support/matches.ts";
import { lastTurnIn } from "../support/outcomes.ts";
import { InvalidMove as GenericInvalidMove } from "../../src/action/action.ts";

import { requiredActions, startMainAction } from "../../src/action/action.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import {
  Away,
  OutOfTime,
  isMatchOver,
  matchWithStatus,
  startMatch,
} from "../../src/match/match.ts";
import {
  InvalidMainAction,
  continueMainTurn,
  loseMainTurn,
  playMainAction,
  playSubTurnMove,
} from "../../src/turn/main-turn.ts";
import { currentActor, startSubTurn } from "../../src/turn/sub-turn.ts";
import {
  Ask,
  Dare,
  Declare,
  InvalidMove,
  Reply,
} from "../support/made-up-actions.ts";
import { threePlayerPartition } from "../support/partitions.ts";
import { AlwaysLowest, stateOfSeed } from "../support/random-states.ts";
import type { MainActionKind } from "../../src/action/action.ts";
import type { MatchState, Player } from "../../src/match/match.ts";

const { Active, Eliminated, Winner } = PlayerStatus;
const P = threePlayerPartition;
const madeUp = [Declare, Ask, Dare];

/** A match with the three made-up main actions; these positions are eliminated. */
function newMatch(playerCount = 3, ...eliminated: readonly number[]) {
  return eliminated.reduce<MatchState>(
    (match, position) => matchWithStatus(match, position, Eliminated),
    startMatch(playerCount, madeUp, AlwaysLowest),
  );
}

const statusesOf = (match: MatchState) =>
  match.players.map((player: Player) => player.status);

/** The current player does this main action; the others act in this order. */
function act(
  match: MatchState,
  kind: MainActionKind,
  move: unknown,
  positions = [2, 3, 1],
) {
  return playMainAction(match, P, { kind, move }, positions);
}

/** Each move is played on the match that the one before returned. */
function submit(match: MatchState, ...moves: readonly unknown[]) {
  return moves.reduce<MatchState>(
    (current, move) => playSubTurnMove(current, P, move),
    match,
  );
}

const outcomeOfLastTurn = (match: MatchState) =>
  lastTurnIn(match.playedTurns).outcome;

/** Who must act in the open sub turn; the case fails when there is none. */
function actorIn({ subTurn }: MatchState): number {
  assert.ok(subTurn !== null);
  return currentActor(subTurn);
}

describe("without a sub turn", () => {
  test("M1 the turn is finished at once, and kept", () => {
    const match = act(newMatch(), Declare, "stay");
    assert.deepEqual(match.playedTurns, [
      {
        position: 1,
        action: startMainAction(Declare, 1, false),
        move: "stay",
        outcome: "stay",
      },
    ]);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
  });

  test("M2 the action can make its player the only Winner", () => {
    const match = act(newMatch(), Declare, "win");
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
    assert.equal(isMatchOver(match), true);
  });

  test("M3 the action can eliminate its player", () => {
    const match = act(newMatch(), Declare, "lose");
    assert.deepEqual(statusesOf(match), [Eliminated, Active, Active]);
    assert.equal(isMatchOver(match), false);
  });

  test("M4 with 2 players, the other wins at once", () => {
    const match = act(newMatch(2), Declare, "lose", [2, 1]);
    assert.deepEqual(statusesOf(match), [Eliminated, Winner]);
  });

  test("M5 the last Active player wins at once", () => {
    const given = { ...newMatch(3, 1), currentPosition: 2 };
    const match = act(given, Declare, "lose", [3, 1, 2]);
    assert.deepEqual(statusesOf(match), [Eliminated, Eliminated, Winner]);
    assert.deepEqual(
      match.playedTurns.map((turn) => turn.position),
      [2],
    );
  });
});

describe("with a sub turn", () => {
  const asked = () => act(newMatch(), Ask, "m");

  test("M6 a sub turn starts, and no turn is finished yet", () => {
    const match = asked();
    assert.equal(actorIn(match), 2);
    assert.deepEqual(match.playedTurns, []);
  });

  test("M7 when the sub turn is over the turn is kept with its moves", () => {
    const match = submit(asked(), "a", "b");
    assert.equal(match.subTurn, null);
    assert.deepEqual(outcomeOfLastTurn(match), ["a", "b"]);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
  });

  test("M8 a move that ends the sub turn leaves 3 out", () => {
    const match = submit(asked(), "end");
    assert.equal(match.subTurn, null);
    assert.deepEqual(outcomeOfLastTurn(match), ["end"]);
  });

  test("M9 the order is the one received", () => {
    const match = act(newMatch(), Ask, "m", [3, 2, 1]);
    assert.equal(actorIn(match), 3);
  });

  test("M10 the engine acts for an eliminated player", () => {
    const match = act(newMatch(3, 2), Ask, "m");
    assert.deepEqual(match.subTurn?.moves, [{ position: 2, move: "a" }]);
    assert.equal(actorIn(match), 3);
  });

  test("M11 the engine acts after a player's own move", () => {
    const match = submit(act(newMatch(3, 3), Ask, "m"), "b");
    assert.equal(match.subTurn, null);
    assert.deepEqual(outcomeOfLastTurn(match), ["b", "a"]);
  });

  test("M12 the status changes only when the sub turn is over", () => {
    const dared = submit(act(newMatch(), Dare, "m"), "a");
    assert.deepEqual(statusesOf(dared), [Active, Active, Active]);
    const match = submit(dared, "a");
    assert.deepEqual(statusesOf(match), [Eliminated, Active, Active]);
  });

  test("M13 an action with a sub turn can make a Winner", () => {
    const match = submit(act(newMatch(), Dare, "m"), "end");
    assert.deepEqual(statusesOf(match), [Winner, Active, Active]);
  });

  test("M14 the same match gives the same new match, with the next random state", () => {
    const given = { ...newMatch(3, 2), randomState: stateOfSeed(5) };
    const [first, second] = [given, given].map((match) => act(match, Ask, "m"));
    assert.deepEqual(second, first);
    assert.notDeepEqual(first?.randomState, stateOfSeed(5));
    assert.deepEqual(given.randomState, stateOfSeed(5));
  });

  test("M15 the random state stays when the players chose every move", () => {
    const given = { ...newMatch(), randomState: stateOfSeed(5) };
    const match = submit(act(given, Ask, "m"), "a", "b");
    assert.equal(match.subTurn, null);
    assert.deepEqual(match.randomState, stateOfSeed(5));
  });
});

describe("a lost main turn", () => {
  const lostTurns = [
    ["L1 the time ran out", OutOfTime],
    ["L2 the player is away", Away],
  ] as const;
  for (const [name, outcome] of lostTurns) {
    test(`${name}: the turn is lost, and nothing else happens`, () => {
      const match = loseMainTurn(newMatch(), outcome);
      assert.deepEqual(match.playedTurns, [
        { position: 1, action: null, move: null, outcome },
      ]);
      assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    });
  }
});

describe("the match passed in stays as it was", () => {
  test("U1 an action without a sub turn gives a new match", () => {
    const match = newMatch();
    const after = unchangedBy(match, (given) => act(given, Declare, "lose"));
    assert.equal(after.players[0]?.status, Eliminated);
    assert.equal(after.playedTurns.length, 1);
  });

  test("U2 an action with a sub turn gives a new match", () => {
    const after = unchangedBy(newMatch(), (given) => act(given, Ask, "m"));
    assert.notEqual(after.subTurn, null);
  });

  test("U3 a move in the sub turn gives a new match", () => {
    const match = act(newMatch(), Ask, "m");
    const after = unchangedBy(match, (given) => submit(given, "a"));
    assert.equal(actorIn(after), 3);
    assert.equal(actorIn(match), 2);
  });

  test("U4 continueMainTurn gives a new match", () => {
    const ask = startMainAction(Ask, 1, false);
    const required = requiredActions(ask, [2, 3, 1]);
    const match = {
      ...newMatch(3, 2),
      subTurn: startSubTurn(ask, "m", required),
    };
    const after = unchangedBy(match, (given) => continueMainTurn(given, P));
    assert.equal(actorIn(after), 3);
    assert.deepEqual(match.subTurn?.moves, []);
  });

  test("U5 a move can be tried without spoiling the match", () => {
    const match = newMatch();
    const asked = unchangedBy(match, (given) => act(given, Ask, "m"));
    const won = unchangedBy(match, (given) => act(given, Declare, "win"));
    assert.equal(actorIn(asked), 2);
    assert.equal(won.players[0]?.status, Winner);
  });

  test("U6 loseMainTurn gives a new match", () => {
    const after = unchangedBy(newMatch(), (given) =>
      loseMainTurn(given, OutOfTime),
    );
    assert.equal(after.playedTurns.length, 1);
  });
});

describe("invalid input", () => {
  test("I1 a move the kind does not allow changes nothing", () => {
    const match = newMatch();
    assert.throws(() => act(match, Declare, "x"), InvalidMove);
    assert.deepEqual(statusesOf(match), [Active, Active, Active]);
    assert.deepEqual(match.playedTurns, []);
  });

  test("I2 a refused move starts no sub turn", () => {
    const match = newMatch();
    assert.throws(() => act(match, Ask, "x"), InvalidMove);
    assert.equal(match.subTurn, null);
  });

  test("I3 a refused move in the sub turn leaves the same player to act", () => {
    const match = act(newMatch(), Ask, "m");
    assert.throws(() => submit(match, "c"), InvalidMove);
    assert.equal(actorIn(match), 2);
  });

  const notAvailable = (error: unknown) =>
    error instanceof InvalidMainAction &&
    error.reason === "this main action is not available";

  test("I4 a chained action cannot be picked", () => {
    // @ts-expect-error -- the types refuse it too, but a client may not have a compiler
    assert.throws(() => act(newMatch(), Reply, "a"), notAvailable);
  });

  test("I5 only the main actions of the match can be picked", () => {
    const onlyDeclare = startMatch(3, [Declare], AlwaysLowest);
    assert.throws(() => act(onlyDeclare, Ask, "m"), notAvailable);
  });
});

describe("precondition failures", () => {
  const won = () => act(newMatch(), Declare, "win");
  const asked = () => act(newMatch(), Ask, "m");
  const alreadyOver = /match is already over/;
  const waits = /main turn waits/;

  test("P1 no main action once the match is over", () => {
    assert.throws(() => act(won(), Declare, "stay"), alreadyOver);
  });

  test("P2 no main action while the sub turn is open", () => {
    assert.throws(() => act(asked(), Declare, "stay"), waits);
  });

  test("P3 no sub turn move without a sub turn", () => {
    assert.throws(() => submit(newMatch(), "a"), /no open sub turn/);
  });

  test("P4 no lost turn once the match is over", () => {
    assert.throws(() => loseMainTurn(won(), OutOfTime), alreadyOver);
  });

  test("P5 no lost main turn while the sub turn is open", () => {
    assert.throws(() => loseMainTurn(asked(), OutOfTime), waits);
  });
});

describe("the error contract", () => {
  test("InvalidMainAction is an InvalidMove that gives its reason", () => {
    const error = new InvalidMainAction(
      "this main action is not available",
      Reply,
    );
    assert.ok(error instanceof GenericInvalidMove);
    assert.equal(typeof error.reason, "string");
    assert.equal(error.name, "InvalidMainAction");
  });
});
