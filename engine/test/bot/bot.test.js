// Cases T, B and P: prototype/deliverable4/interaction4/bot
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
import { highest, lowest } from "../support/random-integers.js";
import { SeededRandomSource } from "../support/random-sources.js";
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

/** How many times each kind is picked in `calls` calls. */
function countPicks(available, calls) {
  const { randomInteger } = new SeededRandomSource();
  const counts = new Map(available.map((kind) => [kind, 0]));
  for (let call = 0; call < calls; call += 1) {
    const kind = botMainAction(available, randomInteger);
    counts.set(kind, counts.get(kind) + 1);
  }
  return counts;
}

const between = (count, low, high) => count >= low && count <= high;

describe("which main action", () => {
  test("T1 the lowest value picks the ending action, the highest the other", () => {
    assert.deepEqual(
      [lowest, highest].map((random) => botMainAction([Ask, End], random)),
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
      [lowest, highest].map((random) => botMainAction([Ask, Tell], random)),
      [Ask, Tell],
    );
  });
});

describe("which move", () => {
  const newMatch = () => startMatch(3, mainActions);
  const asked = () =>
    playMain(startMatch(3, [Ask]), P, { kind: Ask, move: "m" });
  const guessed = () => playMain(newMatch(), P, guessOf([5, 7]));

  test("B1 a main action and its random move", () => {
    assert.deepEqual(botMove(startMatch(3, [Ask]), P, lowest), {
      kind: Ask,
      move: "m",
    });
  });

  test("B2 one of the allowed moves, when the bot must reply", () => {
    assert.deepEqual(
      [lowest, highest].map((random) => botMove(asked(), P, random)),
      ["x", "y"],
    );
  });

  test("B3 a Final Answer, or a guess, of any items", () => {
    assert.deepEqual(
      [lowest, highest].map((random) => botMove(newMatch(), P, random)),
      [
        { kind: FinalAnswerAction, move: [1, 2] },
        { kind: GuessAction, move: [10, 1] },
      ],
    );
  });

  test("B4 every move is one that the rules accept", () => {
    const { randomInteger } = new SeededRandomSource();
    for (let call = 0; call < 300; call += 1) {
      const move = botMove(newMatch(), P, randomInteger);
      submitMove(SequentialMainTurn, newMatch(), P, 1, move, randomInteger);
    }
  });

  test("B5 the only allowed move", () => {
    const { randomInteger } = new SeededRandomSource();
    assert.deepEqual(botMove(guessed(), P, randomInteger), show(5));
  });

  test("B6 the match and the partition stay as they were", () => {
    for (const match of [newMatch(), asked(), guessed()]) {
      const before = snapshotOf({ match, P });
      botMove(match, P, new SeededRandomSource().randomInteger);
      assert.deepEqual({ match, P }, before);
    }
  });
});

describe("precondition failures", () => {
  test("P1 a bot needs a main action to pick", () => {
    assert.throws(() => botMainAction([], lowest), /available is not empty/);
  });
});
