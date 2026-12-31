// Cases T, I and P: prototype/deliverable5/interaction4/action/action
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  ActionChoice,
  MoveSubmitter,
  activeOrPassive,
  automaticMove,
  moveSubmitter,
  requiredActions,
  startMainAction,
  validateMainAction,
} from "../../src/action/action.ts";
import type { ChainedAction, UncheckedKind } from "../../src/action/action.ts";
import * as complete from "../support/made-up-actions.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  stateOfSeed,
} from "../support/random-states.ts";
import { invalidReason } from "../support/verdicts.ts";

// Made-up kinds, so no case depends on a real action.
const { Reply, Ask, Declare } = complete;

// The order after position 2, going around once.
const positions = [3, 1, 2];
const replyBy = (actorPosition: number): ChainedAction => ({
  kind: Reply,
  actorPosition,
});

describe("who acts", () => {
  test("T1 a player still in the match starts a main action", () => {
    const action = startMainAction(Ask, 2, false);
    assert.deepEqual(action, { kind: Ask, actorPosition: 2 });
  });

  test("T2 every other player is required, in order", () => {
    const required = requiredActions(startMainAction(Ask, 2, false), positions);
    assert.deepEqual(required, [replyBy(3), replyBy(1)]);
  });

  test("T3 in the smallest match one player is required", () => {
    const required = requiredActions(startMainAction(Ask, 1, false), [2, 1]);
    assert.deepEqual(required, [replyBy(2)]);
  });

  test("T4 an action that requires nothing names nobody", () => {
    const action = startMainAction(Declare, 2, false);
    assert.deepEqual(requiredActions(action, positions), []);
  });

  test("T5 the chain ends at the chained action", () => {
    assert.deepEqual(requiredActions(replyBy(1), positions), []);
  });

  // validateMainAction accepts a kind that leaves out requires (none).
  test("an action whose kind leaves out requires names nobody", () => {
    const { requires, ...declare } = Declare;
    assert.equal(requires, null);
    const action = startMainAction(declare, 2, false);
    assert.deepEqual(requiredActions(action, positions), []);
  });
});

describe("active or passive", () => {
  test("T6 one allowed move is a passive action", () => {
    assert.equal(activeOrPassive(["a"]), ActionChoice.Passive);
  });

  test("T7 two allowed moves are an active action", () => {
    assert.equal(activeOrPassive(["a", "b"]), ActionChoice.Active);
  });
});

describe("who submits the move", () => {
  test("T8 a player still in the match submits their own move", () => {
    assert.equal(moveSubmitter(false), MoveSubmitter.Actor);
  });

  test("T9 the engine submits for an eliminated player", () => {
    assert.equal(moveSubmitter(true), MoveSubmitter.Engine);
  });

  test("T10 the engine submits the only allowed move, with any random state", () => {
    for (const randomState of [AlwaysLowest, AlwaysHighest, stateOfSeed(5)]) {
      assert.equal(automaticMove(["a"], randomState).chosen, "a");
    }
  });

  test("T11 the engine can pick the first and the last move", () => {
    const moves = ["a", "b", "c"];
    assert.deepEqual(
      [AlwaysLowest, AlwaysHighest].map(
        (randomState) => automaticMove(moves, randomState).chosen,
      ),
      ["a", "c"],
    );
  });

  test("T12 one move or several, the next random state is the same", () => {
    const [one, several] = [["a"], ["a", "b", "c"]].map(
      (moves) => automaticMove(moves, stateOfSeed(5)).randomState,
    );
    assert.deepEqual(one, several);
  });
});

describe("a kind that a client wrote", () => {
  const isValid = (kind: UncheckedKind): boolean =>
    validateMainAction(kind).status === "Valid";
  const without = (kind: UncheckedKind, name: string): UncheckedKind =>
    Object.fromEntries(Object.entries(kind).filter(([key]) => key !== name));

  test("T13 a complete main action without a chained action", () => {
    assert.equal(isValid(complete.Declare), true);
  });

  test("T14 a complete main action and its complete chained action", () => {
    assert.equal(isValid(complete.Ask), true);
  });

  test("T15 canEndMatch: false is an answer, so nothing is missing", () => {
    assert.equal(isValid({ ...complete.Declare, canEndMatch: false }), true);
  });

  // A client may leave out requires instead of writing null: both are "none".
  test("a kind that leaves out requires requires nothing", () => {
    assert.equal(isValid(without(complete.Declare, "requires")), true);
    const reply = without(complete.Reply, "requires");
    assert.equal(isValid({ ...complete.Ask, requires: reply }), true);
  });

  const reasonFor = (kind: UncheckedKind): string =>
    invalidReason(validateMainAction(kind));

  test("I1 a chained action cannot be picked", () => {
    assert.equal(reasonFor(complete.Reply), "only a main action can be picked");
  });

  test("I2 a main action without one of its properties is incomplete", () => {
    const names = [
      "name",
      "canEndMatch",
      "acceptMainMove",
      "outcomeOf",
      "statusAfter",
      "outcomeSeenBy",
      "randomMainMove",
    ];
    for (const name of names) {
      const reason = reasonFor(without(complete.Declare, name));
      assert.equal(reason, "the main action is incomplete", name);
    }
  });

  test("I3 only a chained action can be required", () => {
    const kind = { ...complete.Ask, requires: complete.Declare };
    assert.equal(reasonFor(kind), "only a chained action can be required");
  });

  test("I4 a chained action without one of its functions is incomplete", () => {
    const names = ["name", "allowedMoves", "acceptChainedMove", "endsSubTurn"];
    for (const name of names) {
      const kind = { ...complete.Ask, requires: without(complete.Reply, name) };
      assert.equal(reasonFor(kind), "the chained action is incomplete", name);
    }
  });

  test("I5 a chained action cannot require another one yet", () => {
    const reply = { ...complete.Reply, requires: complete.Reply };
    const kind = { ...complete.Ask, requires: reply };
    assert.equal(
      reasonFor(kind),
      "a chained action cannot require another one yet",
    );
  });

  test("I6 an empty text and a number are not a name", () => {
    for (const name of ["", 7]) {
      const reason = reasonFor({ ...complete.Declare, name });
      assert.equal(reason, "the main action is incomplete", `${name}`);
    }
  });
});

describe("precondition failures", () => {
  test("P1 an eliminated player starts no main action", () => {
    assert.throws(() => startMainAction(Ask, 2, true), /eliminated/);
  });

  test("P2 a chained action cannot be picked", () => {
    assert.throws(() => startMainAction(Reply, 2, false), /must be Main/);
  });

  test("P3 a main action is never required", () => {
    const kind = { ...Declare, requires: Declare };
    // @ts-expect-error -- only a chained kind can be required
    const action = startMainAction(kind, 2, false);
    assert.throws(() => requiredActions(action, positions), /must be Chained/);
  });

  test("P4 an action with no allowed move cannot be classified", () => {
    assert.throws(() => activeOrPassive([]), /at least 1/);
  });

  test("P5 the engine cannot pick from no moves", () => {
    assert.throws(() => automaticMove([], AlwaysLowest), /at least 1/);
  });
});
