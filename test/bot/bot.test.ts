// Cases T, B and P: prototype/deliverable5/interaction2/bot
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  BotTurnsPerEndingAction,
  botMainAction,
  botMove,
} from "../../src/bot/bot.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { startMatch } from "../../src/match/match.ts";
import { SequentialMainTurn } from "../../src/turn/sequential-main-turn.ts";
import { submitMove } from "../../src/turn/turn.ts";
import {
  Ask as AskWithReply,
  Declare,
  Reply as ReplyOfAsk,
} from "../support/made-up-actions.ts";
import { guessOf, mainActions, playMain } from "../support/matches.ts";
import { threePlayerPartition } from "../support/partitions.ts";
import { show } from "../support/player-sets.ts";
import {
  AlwaysHighest,
  AlwaysLowest,
  countsOf,
  manyCalls,
  stateOfSeed,
} from "../support/random-states.ts";
import { copyOf } from "../../src/shared/copy.ts";
import type { MainActionKind } from "../../src/action/action.ts";
import type { Partition } from "../../src/item/item-collection.ts";
import type {
  RandomChoice,
  RandomState,
} from "../../src/randomness/randomness.ts";

// The made-up kinds of this module: only End can end a match, and the
// allowed moves of Reply are x and y.
const Reply = Object.freeze({
  ...ReplyOfAsk,
  allowedMoves: () => ["x", "y"],
  acceptChainedMove: (
    partition: Partition,
    position: number,
    mainMove: unknown,
    move: unknown,
  ) => move,
  endsSubTurn: () => false,
});
const Ask = Object.freeze({ ...AskWithReply, requires: Reply });
const Tell = Object.freeze({ ...Declare, canEndMatch: false });
const End = Object.freeze({ ...Declare, canEndMatch: true });

const P = threePlayerPartition;

/** How many times each kind is picked in `calls` calls, from the seed 1. */
function countPicks(available: readonly MainActionKind[], calls: number) {
  const { chosen } = manyCalls(calls, (state) =>
    botMainAction(available, state),
  );
  const counts = countsOf(chosen);
  return (kind: MainActionKind): number => counts.get(kind) ?? 0;
}

/** What was picked with AlwaysLowest, and then with AlwaysHighest. */
const lowestThenHighest = <T>(
  choose: (state: RandomState) => RandomChoice<T>,
): readonly T[] =>
  [AlwaysLowest, AlwaysHighest].map((state) => choose(state).chosen);

const between = (count: number, low: number, high: number) =>
  count >= low && count <= high;

describe("which main action", () => {
  test("T1 AlwaysLowest picks the ending action, AlwaysHighest the other", () => {
    assert.deepEqual(
      lowestThenHighest((state: RandomState) =>
        botMainAction([Ask, End], state),
      ),
      [End, Ask],
    );
  });

  test(`T2 an ending action 1 time in ${BotTurnsPerEndingAction}`, () => {
    const counts = countPicks([Ask, End], 5000);
    assert.ok(between(counts(End), 800, 1200), `${counts(End)}`);
    assert.equal(counts(Ask), 5000 - counts(End));
  });

  test("T3 the others share what is left", () => {
    const counts = countPicks([Ask, Tell, End], 5000);
    assert.ok(between(counts(End), 800, 1200), `${counts(End)}`);
    assert.ok(counts(Ask) >= 1700 && counts(Tell) >= 1700);
  });

  test("T4 only an ending action: there is nothing else to pick", () => {
    assert.equal(countPicks([End], 100)(End), 100);
  });

  test("T5 none of them can end the match", () => {
    assert.deepEqual(
      lowestThenHighest((state: RandomState) =>
        botMainAction([Ask, Tell], state),
      ),
      [Ask, Tell],
    );
  });
});

describe("which move", () => {
  /** A new real match: its random state is the one the bot uses. */
  const newMatch = (randomState: RandomState = AlwaysLowest) =>
    startMatch(3, mainActions, randomState);
  const asked = (randomState: RandomState = AlwaysLowest) =>
    playMain(startMatch(3, [Ask], randomState), P, { kind: Ask, move: "m" });
  const guessed = () => playMain(newMatch(), P, guessOf([5, 7]));

  test("B1 a main action and its random move", () => {
    assert.deepEqual(botMove(startMatch(3, [Ask], AlwaysLowest), P).chosen, {
      kind: Ask,
      move: "m",
    });
  });

  test("B2 one of the allowed moves, when the bot must reply", () => {
    assert.deepEqual(
      lowestThenHighest((state: RandomState) => botMove(asked(state), P)),
      ["x", "y"],
    );
  });

  test("B3 a Final Answer, or a guess, of any items", () => {
    assert.deepEqual(
      lowestThenHighest((state: RandomState) => botMove(newMatch(state), P)),
      [
        { kind: FinalAnswerAction, move: [1, 2] },
        { kind: GuessAction, move: [10, 1] },
      ],
    );
  });

  test("B4 every move is one that the rules accept, in 300 matches with the seeds 1 to 300", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const match = newMatch(stateOfSeed(seed));
      const move = botMove(match, P);
      const afterChoice = { ...match, randomState: move.randomState };
      submitMove(SequentialMainTurn, afterChoice, P, 1, move.chosen);
    }
  });

  test("B5 the only allowed move, with any random state", () => {
    for (const state of [AlwaysLowest, AlwaysHighest, stateOfSeed(5)]) {
      const match = { ...guessed(), randomState: state };
      assert.deepEqual(botMove(match, P).chosen, show(5));
    }
  });

  test("B6 the match and the partition stay as they were", () => {
    const state = stateOfSeed(5);
    for (const match of [newMatch(state), asked(state), guessed()]) {
      const before = copyOf({ match, P });
      botMove(match, P);
      assert.deepEqual({ match, P }, before);
    }
  });

  test("B7 a bot always does the same in the same match", () => {
    const [first, second] = [5, 5].map((seed) =>
      botMove(newMatch(stateOfSeed(seed)), P),
    );
    assert.deepEqual(first?.chosen, {
      kind: GuessAction,
      move: [2, 10],
    });
    assert.deepEqual(second, first);
  });
});

describe("precondition failures", () => {
  test("P1 a bot needs a main action to pick", () => {
    assert.throws(
      () => botMainAction([], AlwaysLowest),
      /available is not empty/,
    );
  });
});
