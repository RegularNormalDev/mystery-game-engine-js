// Cases T, I, P and A: prototype/deliverable5/interaction1/action/guessing-response
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { InvalidMove as GenericInvalidMove } from "../../src/action/action.ts";

import {
  InvalidResponse,
  allowedResponses,
  matchingItems,
  acceptResponse,
  GuessingResponseAction,
} from "../../src/action/guessing-response.ts";
import {
  ActionChoice,
  activeOrPassive,
  automaticMove,
  requiredActions,
  startMainAction,
} from "../../src/action/action.ts";
import type { Response } from "../../src/action/guessing-response.ts";
import type { Item } from "../../src/item/item-collection.ts";
import type { RandomState } from "../../src/randomness/randomness.ts";
import type { Cases } from "../support/cases.ts";
import { show, skip, withPlayerSets } from "../support/player-sets.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  stateOfSeed,
} from "../support/random-states.ts";

const P = withPlayerSets([3, 4, 5], [6]);
const allowedFor = (guess: readonly Item[]): readonly Response[] =>
  allowedResponses(matchingItems(P, 1, guess));
const respond = (guess: readonly Item[], response: Response): Response =>
  acceptResponse(P, 1, guess, response);
const sorted = (items: readonly Item[]): readonly Item[] =>
  [...items].sort((a, b) => a - b);

describe("results", () => {
  test("T1 with no match only Skip is allowed", () => {
    assert.deepEqual(allowedFor([1, 7]), [skip]);
  });

  test("T2 Skip is accepted with no match", () => {
    assert.deepEqual(respond([1, 7], skip), skip);
  });

  test("T3 with one match it must be shown", () => {
    assert.deepEqual(allowedFor([1, 4]), [show(4)]);
  });

  test("T4 showing the one match is accepted", () => {
    assert.deepEqual(respond([1, 4], show(4)), show(4));
  });

  test("T5 with several matches any one may be shown", () => {
    assert.deepEqual(allowedFor([3, 4]), [show(3), show(4)]);
  });

  test("T6 each of several matches is accepted", () => {
    assert.deepEqual(respond([3, 4], show(3)), show(3));
    assert.deepEqual(respond([3, 4], show(4)), show(4));
  });

  test("T7 guess order does not matter", () => {
    assert.deepEqual(sorted(matchingItems(P, 1, [4, 3])), [3, 4]);
  });

  test("T10 other sets do not count", () => {
    assert.deepEqual(matchingItems(P, 1, [1, 6]), []);
  });

  test("T11 the responder's own set counts", () => {
    assert.deepEqual(matchingItems(P, 2, [1, 6]), [6]);
  });

  test("T12 the partition is unchanged", () => {
    const before = structuredClone(P);
    respond([3, 4], show(3));
    assert.deepEqual(P, before);
  });
});

function assertRejected(call: () => unknown, reason: string): void {
  assert.throws(call, (error) => {
    assert.ok(error instanceof InvalidResponse);
    assert.equal(error.reason, reason);
    assert.match(error.message, /expected .*, got /);
    return true;
  });
}

const mustShow = "a matching item must be shown";
const mustSkip = "no matching item: the response must be Skip";
const onlyMatching = "only a matching item can be shown";

describe("invalid input", () => {
  const badResponses: Cases<
    [name: string, guess: Item[], response: Response, reason: string]
  > = [
    ["I5 skipping one match", [1, 4], skip, mustShow],
    ["I6 skipping several matches", [3, 4], skip, mustShow],
    ["I7 showing with no match", [1, 7], show(7), mustSkip],
    ["I8 showing a held item not guessed", [1, 4], show(3), onlyMatching],
    ["I9 showing a guessed item not held", [1, 4], show(1), onlyMatching],
  ];

  for (const [name, guess, response, reason] of badResponses) {
    test(name, () => {
      assertRejected(() => respond(guess, response), reason);
    });
  }
});

describe("precondition failures", () => {
  test("P1 the responder has no player set", () => {
    assert.throws(() => matchingItems(P, 3, [1, 7]), {
      name: "Error",
      message: /no Player Set.*position 3/,
    });
  });
});

describe("as an action", () => {
  const choiceFor = (guess: readonly Item[]) =>
    activeOrPassive(allowedFor(guess));
  const submitted = (
    guess: readonly Item[],
    randomState: RandomState = AlwaysLowest,
  ): Response => automaticMove(allowedFor(guess), randomState).chosen;

  test("A1 with no matching item the action is passive", () => {
    assert.equal(choiceFor([1, 7]), ActionChoice.Passive);
  });

  test("A2 with one matching item the action is passive", () => {
    assert.equal(choiceFor([1, 4]), ActionChoice.Passive);
  });

  test("A3 with two matching items the action is active", () => {
    assert.equal(choiceFor([3, 4]), ActionChoice.Active);
  });

  test("A4 the engine skips for an eliminated player with no match, with any random state", () => {
    for (const randomState of [AlwaysLowest, AlwaysHighest, stateOfSeed(5)]) {
      assert.deepEqual(submitted([1, 7], randomState), skip);
    }
  });

  test("A5 the engine shows the only match, with any random state", () => {
    for (const randomState of [AlwaysLowest, AlwaysHighest, stateOfSeed(5)]) {
      assert.deepEqual(submitted([1, 4], randomState), show(4));
    }
  });

  test("A6 the engine can show either of two matches", () => {
    assert.deepEqual(submitted([3, 4]), show(3));
    assert.deepEqual(submitted([3, 4], AlwaysHighest), show(4));
  });

  test("A7 every move the engine submits is accepted", () => {
    const cases: Cases<[guess: Item[], end: RandomState]> = [
      [[1, 7], AlwaysLowest],
      [[1, 4], AlwaysLowest],
      [[3, 4], AlwaysLowest],
      [[3, 4], AlwaysHighest],
    ];
    for (const [guess, end] of cases) {
      const response = submitted(guess, end);
      assert.deepEqual(respond(guess, response), response);
    }
  });

  test("A8 a response requires nothing next", () => {
    const action = { kind: GuessingResponseAction, actorPosition: 2 };
    assert.deepEqual(requiredActions(action, [1, 2]), []);
  });

  test("A9 the kind gives the allowed moves of a responder", () => {
    const { allowedMoves } = GuessingResponseAction;
    assert.deepEqual(allowedMoves(P, 1, [1, 7]), [skip]);
    assert.deepEqual(allowedMoves(P, 1, [1, 4]), [show(4)]);
    const byItem = (a: Response, b: Response) => (a.item ?? 0) - (b.item ?? 0);
    assert.deepEqual([...allowedMoves(P, 1, [3, 4])].sort(byItem), [
      show(3),
      show(4),
    ]);
  });

  test("A10 only a Show ends the sub turn", () => {
    assert.equal(GuessingResponseAction.endsSubTurn(show(4)), true);
    assert.equal(GuessingResponseAction.endsSubTurn(skip), false);
  });

  test("I10 the kind refuses a response as acceptResponse does", () => {
    assertRejected(
      () => GuessingResponseAction.acceptChainedMove(P, 1, [1, 4], skip),
      mustShow,
    );
  });

  test("P2 a response cannot be picked without a guess", () => {
    assert.throws(
      () => startMainAction(GuessingResponseAction, 1, false),
      /must be Main/,
    );
  });
});

describe("the error contract", () => {
  test("InvalidResponse is an InvalidMove that gives its reason", () => {
    const error = new InvalidResponse(
      "a matching item must be shown",
      { type: "Skip" },
      [4],
    );
    assert.ok(error instanceof GenericInvalidMove);
    assert.equal(typeof error.reason, "string");
    assert.equal(error.name, "InvalidResponse");
  });
});
