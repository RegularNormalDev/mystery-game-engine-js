// Cases T, B and P: prototype/deliverable4/interaction5/bot
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  BotTurnsPerEndingAction,
  botMainAction,
  botMove,
} from "../../src/bot/bot.js";
import { FinalAnswerAction } from "../../src/action/final-answer.js";
import { GuessAction } from "../../src/action/guess.js";
import { startMatch } from "../../src/match/match.js";
import { SequentialMainTurn } from "../../src/turn/sequential-main-turn.js";
import { submitMove } from "../../src/turn/turn.js";
import {
  Ask as AskWithReply,
  Declare,
  Reply as ReplyOfAsk,
} from "../support/made-up-actions.js";
import { guessOf, mainActions, playMain } from "../support/matches.js";
import { threePlayerPartition } from "../support/partitions.js";
import { show } from "../support/player-sets.js";
import {
  AlwaysHighest,
  AlwaysLowest,
  countsOf,
  manyCalls,
} from "../support/random-states.js";
import { snapshotOf } from "../support/snapshot.js";

// The made-up kinds of this module: only End can end a match, and the
// allowed moves of Reply are x and y.
const Reply = Object.freeze({
  ...ReplyOfAsk,
  allowedMoves: () => ["x", "y"],
  acceptChainedMove: (partition, position, mainMove, move) => move,
  endsSubTurn: () => false,
});
const Ask = Object.freeze({ ...AskWithReply, requires: Reply });
const Tell = Object.freeze({ ...Declare, canEndMatch: false });
const End = Object.freeze({ ...Declare, canEndMatch: true });

const P = threePlayerPartition;

/** How many times each kind is picked in `calls` calls, from the seed 1. */
function countPicks(available, calls) {
  const { chosen } = manyCalls(calls, (state) =>
    botMainAction(available, state),
  );
  const counts = countsOf(chosen);
  return new Map(available.map((kind) => [kind, counts.get(kind) ?? 0]));
}

/** What was picked with AlwaysLowest, and then with AlwaysHighest. */
const lowestThenHighest = (choose) =>
  [AlwaysLowest, AlwaysHighest].map((state) => choose(state).chosen);

const between = (count, low, high) => count >= low && count <= high;

describe("which main action", () => {
  test("T1 AlwaysLowest picks the ending action, AlwaysHighest the other", () => {
    assert.deepEqual(
      lowestThenHighest((state) => botMainAction([Ask, End], state)),
      [End, Ask],
    );
  });

  test(`T2 an ending action 1 time in ${BotTurnsPerEndingAction}`, () => {
    const counts = countPicks([Ask, End], 5000);
    assert.ok(between(counts.get(End), 800, 1200), `${counts.get(End)}`);
    assert.equal(counts.get(Ask), 5000 - counts.get(End));
  });

  test("T3 the others share what is left", () => {
    const counts = countPicks([Ask, Tell, End], 5000);
    assert.ok(between(counts.get(End), 800, 1200), `${counts.get(End)}`);
    assert.ok(counts.get(Ask) >= 1700 && counts.get(Tell) >= 1700);
  });

  test("T4 only an ending action: there is nothing else to pick", () => {
    assert.equal(countPicks([End], 100).get(End), 100);
  });

  test("T5 none of them can end the match", () => {
    assert.deepEqual(
      lowestThenHighest((state) => botMainAction([Ask, Tell], state)),
      [Ask, Tell],
    );
  });
});

describe("which move", () => {
  /** A new real match: its random state is the one the bot uses. */
  const newMatch = (randomState = AlwaysLowest) =>
    startMatch(3, mainActions, randomState);
  const asked = (randomState = AlwaysLowest) =>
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
      lowestThenHighest((state) => botMove(asked(state), P)),
      ["x", "y"],
    );
  });

  test("B3 a Final Answer, or a guess, of any items", () => {
    assert.deepEqual(
      lowestThenHighest((state) => botMove(newMatch(state), P)),
      [
        { kind: FinalAnswerAction, move: [1, 2] },
        { kind: GuessAction, move: [10, 1] },
      ],
    );
  });

  test("B4 every move is one that the rules accept, in 300 matches with the seeds 1 to 300", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const match = newMatch(seed);
      const move = botMove(match, P);
      const afterChoice = { ...match, randomState: move.randomState };
      submitMove(SequentialMainTurn, afterChoice, P, 1, move.chosen);
    }
  });

  test("B5 the only allowed move, with any random state", () => {
    for (const state of [AlwaysLowest, AlwaysHighest, 5]) {
      const match = { ...guessed(), randomState: state };
      assert.deepEqual(botMove(match, P).chosen, show(5));
    }
  });

  test("B6 the match and the partition stay as they were", () => {
    for (const match of [newMatch(5), asked(5), guessed()]) {
      const before = snapshotOf({ match, P });
      botMove(match, P);
      assert.deepEqual({ match, P }, before);
    }
  });

  test("B7 a bot always does the same in the same match", () => {
    const [first, second] = [5, 5].map((seed) => botMove(newMatch(seed), P));
    assert.deepEqual(first.chosen, {
      kind: FinalAnswerAction,
      move: [10, 9],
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
