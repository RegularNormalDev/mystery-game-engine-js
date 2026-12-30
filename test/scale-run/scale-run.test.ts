// Cases R and I: prototype/deliverable5/interaction1/scale-run
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { guessOutcomeOf } from "../support/outcomes.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import { changeable } from "../support/changeable.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { finalAnswerSetOf } from "../../src/item/item-collection.ts";
import {
  ReportStatus,
  runGame,
  runScale,
} from "../../src/scale-run/scale-run.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { Ask } from "../support/made-up-actions.ts";
import { AlwaysLowest, shortSeed } from "../support/random-states.ts";
import { answer, ask, guess } from "../support/sessions.ts";
import type { MainActionKind } from "../../src/action/action.ts";
import type { GameSettings } from "../../src/game/game-settings.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type {
  ClientMoveFor,
  CompletedReport,
  GameReport,
  SizesToTry,
} from "../../src/scale-run/scale-run.ts";

const { Completed, Invalid } = ReportStatus;
const { Active, Eliminated, Winner } = PlayerStatus;

const Guess = {
  ...completeGame(["a"]),
  mainActions: [GuessAction],
  chosenPositions: [1],
  mainTurnLimit: 1,
};
const onlyAnswers = {
  ...completeGame(["a"]),
  mainActions: [FinalAnswerAction],
  chosenPositions: [1],
};
const sizesToTry = (changes: Partial<SizesToTry> = {}): SizesToTry => ({
  globalSizes: [null],
  finalAnswerSetSizes: [2],
  playerCounts: [3],
  playerSetSizes: [2],
  ...changes,
});
const Six = sizesToTry({ globalSizes: [10, 20], playerCounts: [2, 3, 4] });

const answerIn = (partition: Partition): readonly Item[] =>
  finalAnswerSetOf(partition).items;

/** The client's move: on a main turn, `mainMoveOf`; when responding, the first allowed move. */
const playing =
  (mainMoveOf: (partition: Partition) => unknown): ClientMoveFor =>
  (view, partition) =>
    view.player.allowedMoves?.[0] ?? mainMoveOf(partition);

const guessesTheAnswer = playing((partition: Partition) =>
  guess(answerIn(partition)),
);
const givesTheAnswer = playing((partition: Partition) =>
  answer(answerIn(partition)),
);

/** A run with the seed 5, unless a case names another: any seed gives what these cases say. */
function run(
  settings: GameSettings,
  sizes: SizesToTry,
  clientMoveFor: ClientMoveFor,
  seed = shortSeed(5),
) {
  return runScale(settings, sizes, clientMoveFor, seed);
}

const statusesOf = (reports: readonly GameReport[]) =>
  reports.map((report) => report.status);
/** The case fails when the game was not played to its end. */
function completed(report: GameReport): CompletedReport {
  assert.ok(report.status === Completed);
  return report;
}
const winnersOf = (report: GameReport) =>
  completed(report).players.filter((player) => player.status === Winner);

describe("results", () => {
  test("R1 the client guesses: everyone skips and nobody wins", () => {
    const reports = run(Guess, Six, guessesTheAnswer);
    assert.equal(reports.length, 6);
    for (const report of reports.map(completed)) {
      assert.equal(report.playedTurns.length, 1);
      const { skippedBy } = guessOutcomeOf(entryAt(report.playedTurns, 0));
      assert.equal(skippedBy.length, report.sizes.playerCount - 1);
      assert.deepEqual(winnersOf(report), []);
    }
  });

  test("R2 a bot guesses, and the client is the first to respond", () => {
    const reports = run(
      { ...Guess, chosenPositions: [2] },
      Six,
      guessesTheAnswer,
    );
    assert.equal(reports.length, 6);
    for (const report of reports.map(completed)) {
      assert.equal(report.playedTurns.length, 1);
      const turn = entryAt(report.playedTurns, 0);
      assert.equal(turn.position, 1);
      assert.ok(Array.isArray(turn.move));
      assert.equal(turn.move.length, 2);
      const firstResponder =
        guessOutcomeOf(turn).skippedBy[0] ?? guessOutcomeOf(turn).shownBy;
      assert.equal(firstResponder, 2);
    }
  });

  test("R3 the client gives the Final Answer Set and is the only Winner", () => {
    const reports = run(onlyAnswers, Six, givesTheAnswer);
    assert.deepEqual(statusesOf(reports), Array(6).fill(Completed));
    for (const report of reports.map(completed)) {
      assert.equal(report.playedTurns.length, 1);
      assert.deepEqual(report.players[0]?.status, Winner);
      assert.equal(winnersOf(report).length, 1);
    }
  });

  test("R4 a Final Answer that misses an item: another position wins", () => {
    const missesOne = playing((partition: Partition) => {
      const [, kept] = answerIn(partition);
      const outside = partition.globalItemSet.find(
        (item: Item) => !answerIn(partition).includes(item),
      );
      return answer([outside, kept]);
    });
    const reports = run(onlyAnswers, Six, missesOne);
    assert.deepEqual(statusesOf(reports), Array(6).fill(Completed));
    for (const report of reports.map(completed)) {
      assert.equal(report.players[0]?.status, Eliminated);
      assert.equal(winnersOf(report).length, 1);
    }
  });

  test("R5 a whole match against bots has exactly one Winner", () => {
    const reports = run(completeGame(["a"]), Six, guessesTheAnswer);
    assert.deepEqual(statusesOf(reports), Array(6).fill(Completed));
    for (const report of reports) {
      assert.equal(winnersOf(report).length, 1);
    }
  });

  test("R6 a made-up action, as the main action and as the response", () => {
    const onlyAsk = { ...Guess, mainActions: [Ask] };
    const asking = playing(() => ask);
    for (const settings of [onlyAsk, { ...onlyAsk, chosenPositions: [2] }]) {
      const reports = run(settings, Six, asking);
      assert.deepEqual(statusesOf(reports), Array(6).fill(Completed));
      assert.ok(
        reports
          .map(completed)
          .every((report) => report.playedTurns.length === 1),
      );
    }
  });

  test("R7 the items left over follow the total", () => {
    const sizes = sizesToTry({ globalSizes: [null, 8, 11] });
    const reports = run(Guess, sizes, guessesTheAnswer);
    assert.deepEqual(
      reports
        .map(completed)
        .map((report) => report.partition.remainingItemSet.length),
      [0, 0, 3],
    );
  });

  test("R8 the largest Final Answer Set", () => {
    const sizes = sizesToTry({
      globalSizes: [6],
      finalAnswerSetSizes: [4],
      playerCounts: [2],
      playerSetSizes: [1],
    });
    const reports = run(onlyAnswers, sizes, givesTheAnswer);
    const report = completed(entryAt(reports, 0));
    assert.deepEqual(
      report.players.map((player) => player.status),
      [Winner, Active],
    );
    assert.deepEqual(report.partition.remainingItemSet, []);
  });

  test("R9 only the number of bots changes", () => {
    const settings = {
      ...completeGame(["a", "b"]),
      mainActions: [GuessAction],
      mainTurnLimit: 1,
    };
    const sizes = sizesToTry({ playerCounts: [2, 3] });
    const reports = run(settings, sizes, guessesTheAnswer);
    assert.deepEqual(
      reports
        .map(completed)
        .map((report) => [report.players.length, report.views.length]),
      [
        [2, 2],
        [3, 2],
      ],
    );
  });

  test("R10 the same seed gives the same reports", () => {
    const twice = [1, 2].map(() =>
      run(completeGame(["a"]), Six, guessesTheAnswer, shortSeed(5)),
    );
    assert.deepEqual(twice[0], twice[1]);
  });

  test("R13 a game of a run can be repeated on its own", () => {
    const reports = run(
      completeGame(["a"]),
      Six,
      guessesTheAnswer,
      shortSeed(5),
    );
    const first = entryAt(reports, 0);
    const sized = {
      ...completeGame(["a"]),
      globalSize: 10,
      finalAnswerSetSize: 2,
      playerSetSize: 2,
      botCount: 1,
    };
    assert.deepEqual(first.sizes.playerCount, 2);
    assert.deepEqual(runGame(sized, guessesTheAnswer, shortSeed(5)), first);
  });

  test("R11 a report has the sizes, every set, every full outcome and the views", () => {
    const reports = run(Guess, sizesToTry(), guessesTheAnswer);
    const report = completed(entryAt(reports, 0));
    assert.deepEqual(report.sizes, {
      globalSize: 8,
      finalAnswerSetSize: 2,
      playerCount: 3,
      playerSetSize: 2,
    });
    assert.equal(report.partition.subsets.length, 4);
    assert.equal(report.playedTurns[0]?.action?.kind, GuessAction);
    assert.ok(
      Array.isArray(guessOutcomeOf(entryAt(report.playedTurns, 0)).skippedBy),
    );
    assert.deepEqual(
      report.views.map((view) => view.player.position),
      [1],
    );
    assert.equal(report.views[0]?.isGameOver, true);
  });

  describe("R12 a client can find an action that is not pure", () => {
    const sizes = sizesToTry();
    const withOnly = (kind: MainActionKind) => ({
      ...Guess,
      mainActions: [kind],
    });
    const runWith = (kind: MainActionKind) =>
      runScale(
        withOnly(kind),
        sizes,
        playing(() => ({ kind, move: "m" })),
        AlwaysLowest,
      );

    test("R12 a pure action gives identical reports, with the sets as distributed", () => {
      const [first, second] = [runWith(Ask), runWith(Ask)];
      assert.deepEqual(first, second);
      const [subsetOfFinalAnswer, ofPosition1] = completed(entryAt(first, 0))
        .partition.subsets;
      assert.deepEqual(subsetOfFinalAnswer?.items, [1, 2]);
      assert.deepEqual(ofPosition1?.items, [3, 4]);
    });

    test("R12 an action that counts how often it was played", () => {
      let played = 0;
      const Counting = Object.freeze({
        ...Ask,
        outcomeOf: () => {
          played += 1;
          return played;
        },
      });
      const [first, second] = [runWith(Counting), runWith(Counting)];
      assert.notDeepEqual(first, second);
    });

    test("R12 an action that changes a set", () => {
      const Changing: MainActionKind = Object.freeze({
        ...Ask,
        acceptMainMove: (partition: Partition, move: unknown) => {
          changeable(entryAt(partition.subsets, 0).items).reverse();
          return move;
        },
      });
      const report = completed(entryAt(runWith(Changing), 0));
      assert.notDeepEqual(report.partition.subsets[0]?.items, [1, 2]);
    });
  });
});

describe("invalid input", () => {
  test("I1 sets that do not fit: only that game is Invalid", () => {
    const reports = run(
      Guess,
      sizesToTry({ globalSizes: [7, 10] }),
      guessesTheAnswer,
    );
    assert.deepEqual(statusesOf(reports), [Invalid, Completed]);
    assert.equal(reports[0]?.reason, "not enough items for every set");
    assert.equal(reports[0]?.partition, null);
  });

  test("I2 too few and too many players", () => {
    const sizes = sizesToTry({ playerCounts: [0, 1, 2, 8, 9] });
    const reports = run(Guess, sizes, guessesTheAnswer);
    assert.deepEqual(statusesOf(reports), [
      Invalid,
      Invalid,
      Completed,
      Completed,
      Invalid,
    ]);
    assert.deepEqual(
      reports.map((report) => report.reason),
      [
        "the number of bots must be 0 or more",
        "at least 2 players are needed",
        null,
        null,
        "at most 8 players can play",
      ],
    );
  });

  test("I3 an invalid move of the client stops only that game", () => {
    const emptyWithTen = playing((partition: Partition) =>
      partition.globalItemSet.length === 10
        ? guess([])
        : guess(answerIn(partition)),
    );
    const reports = run(Guess, Six, emptyWithTen);
    assert.deepEqual(statusesOf(reports), [
      ...Array(3).fill(Invalid),
      ...Array(3).fill(Completed),
    ]);
    assert.deepEqual(
      reports.slice(0, 3).map((report) => report.reason),
      Array(3).fill("guess must not be empty"),
    );
  });

  test("I4 a game that could never end is Invalid", () => {
    const reports = run(
      { ...Guess, mainTurnLimit: null },
      Six,
      guessesTheAnswer,
    );
    assert.deepEqual(
      [...new Set(reports.map((report) => report.reason))],
      [
        "without a limit of main turns, some main action must be able to end the match",
      ],
    );
    assert.deepEqual(statusesOf(reports), Array(6).fill(Invalid));
  });
});
