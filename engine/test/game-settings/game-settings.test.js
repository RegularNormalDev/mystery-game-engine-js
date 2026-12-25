// Cases C, S, V and I: prototype/deliverable4/interaction3/game-settings
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { FinalAnswerAction } from "../../src/action/final-answer/final-answer.js";
import { GuessAction } from "../../src/action/guess/guess.js";
import { GuessingResponseAction } from "../../src/action/guessing-response/guessing-response.js";
import {
  IsolatedRole,
  completeGame,
  isolatedGame,
  setSizesOf,
  validateGameSettings,
} from "../../src/game-settings/game-settings.js";
import { SequentialMainTurn } from "../../src/turn/sequential-main-turn.js";
import { createTimeLimits } from "../../src/turn/turn.js";
import { Ask, Dare } from "../support/made-up-actions.js";

const { Main, Chained } = IsolatedRole;
const Four = completeGame(["a", "b", "c", "d"]);
const guessAlone = isolatedGame("a", GuessAction, Main);
const reasonOf = (settings) => validateGameSettings(settings).reason;

describe("the complete game", () => {
  test("C1 2 items for each of 4 players, 2 in the Final Answer Set: 10", () => {
    assert.deepEqual(setSizesOf(Four), {
      globalSize: 10,
      finalAnswerSetSize: 2,
      playerCount: 4,
      playerSetSize: 2,
    });
  });

  test("C2 the total follows the other sizes", () => {
    assert.equal(setSizesOf(completeGame(["a", "b", "c"])).globalSize, 8);
  });

  test("C3 a bigger Final Answer Set makes a bigger total", () => {
    const settings = { ...Four, finalAnswerSetSize: 3 };
    assert.equal(setSizesOf(settings).globalSize, 11);
  });

  test("C4 a total given by the client is used, so items are left over", () => {
    const settings = { ...Four, finalAnswerSetSize: 3, globalSize: 15 };
    assert.equal(setSizesOf(settings).globalSize, 15);
  });

  test("C5 its other blocks", () => {
    assert.deepEqual(Four.mainActions, [GuessAction, FinalAnswerAction]);
    assert.equal(Four.turnType, SequentialMainTurn);
    assert.deepEqual(Four.timeLimits, createTimeLimits());
    assert.equal(Four.enginePlayers, 0);
    assert.equal(Four.isolatedRole, null);
  });
});

describe("an isolated game", () => {
  test("S1 one ID, one player of the Engine, and the smallest sizes", () => {
    assert.deepEqual(guessAlone.playerIds, ["a"]);
    assert.equal(guessAlone.enginePlayers, 1);
    assert.deepEqual(setSizesOf(guessAlone), {
      globalSize: 3,
      finalAnswerSetSize: 1,
      playerCount: 2,
      playerSetSize: 1,
    });
    assert.deepEqual(guessAlone.mainActions, [GuessAction]);
    assert.equal(guessAlone.isolatedRole, Main);
  });

  test("S2 the same game, with the other role", () => {
    const responding = isolatedGame("a", GuessAction, Chained);
    assert.deepEqual(responding, { ...guessAlone, isolatedRole: Chained });
  });

  test("S3 more players of the Engine", () => {
    const sizes = setSizesOf({ ...guessAlone, enginePlayers: 3 });
    assert.equal(sizes.playerCount, 4);
    assert.equal(sizes.globalSize, 5);
  });
});

describe("valid settings", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const valid = [
    ...[2, 3, 4, 5, 6, 7, 8].map((count) => [
      `V1 completeGame with ${count} IDs`,
      completeGame(ids.slice(0, count)),
    ]),
    ["V2 only a Final Answer", { ...Four, mainActions: [FinalAnswerAction] }],
    [
      "V3 a new action added",
      { ...Four, mainActions: [...Four.mainActions, Ask] },
    ],
    [
      "V4 only a new action that can end a match",
      { ...Four, mainActions: [Dare] },
    ],
    ["V5 time limits", { ...Four, timeLimits: createTimeLimits(30, 10) }],
    ["V6 the guess, as the main action", guessAlone],
    ["V6 the guess, as the response", isolatedGame("a", GuessAction, Chained)],
    ["V7 the Final Answer alone", isolatedGame("a", FinalAnswerAction, Main)],
    ["V8 a new action alone", isolatedGame("a", Ask, Main)],
    ["V8 its chained action alone", isolatedGame("a", Ask, Chained)],
  ];

  for (const [name, settings] of valid) {
    test(name, () => {
      assert.deepEqual(validateGameSettings(settings), { status: "Valid" });
    });
  }
});

describe("invalid input", () => {
  const AskWithoutOutcome = Object.fromEntries(
    Object.entries(Ask).filter(([name]) => name !== "outcomeOf"),
  );
  const nineIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
  const invalid = [
    ["I1 one player", completeGame(["a"]), "at least 2 players are needed"],
    ["I2 nine players", completeGame(nineIds), "at most 8 players can play"],
    ["I3 a repeated ID", completeGame(["a", "b", "a"]), "repeated player ID"],
    [
      "I4 sets that do not fit",
      { ...Four, finalAnswerSetSize: 3, globalSize: 10 },
      "not enough items for every set",
    ],
    [
      "I5 no main action",
      { ...Four, mainActions: [] },
      "at least one main action is needed",
    ],
    [
      "I6 only guesses: nobody can win",
      { ...Four, mainActions: [GuessAction] },
      "no main action can end the match",
    ],
    [
      "I7 an incomplete new action",
      { ...Four, mainActions: [...Four.mainActions, AskWithoutOutcome] },
      "the main action is incomplete",
    ],
    [
      "I8 a chained action as a main action",
      { ...Four, mainActions: [...Four.mainActions, GuessingResponseAction] },
      "only a main action can be picked",
    ],
    [
      "I9 a time limit of 0 for the main turn",
      { ...Four, timeLimits: createTimeLimits(0, 10) },
      "a time limit must be more than 0",
    ],
    [
      "I9 a time limit of 0 for a response",
      { ...Four, timeLimits: createTimeLimits(30, 0) },
      "a time limit must be more than 0",
    ],
    ["I10 no turn type", { ...Four, turnType: null }, "a turn type is needed"],
    [
      "I11 a player of the Engine in a whole match",
      { ...completeGame(["a", "b", "c"]), enginePlayers: 1 },
      "the Engine only plays in an isolated game",
    ],
    [
      "I12 the response to an action that requires none",
      isolatedGame("a", FinalAnswerAction, Chained),
      "this main action requires no chained action",
    ],
    [
      "I13 two main actions alone",
      { ...guessAlone, mainActions: [GuessAction, FinalAnswerAction] },
      "an isolated game has one main action",
    ],
    [
      "I14 two players of the client alone",
      { ...guessAlone, playerIds: ["a", "b"] },
      "an isolated game has one player of the client",
    ],
    [
      "I15 nobody for the Engine to play",
      { ...guessAlone, enginePlayers: 0 },
      "at least 2 players are needed",
    ],
    [
      "I16 too many players of the Engine",
      { ...guessAlone, enginePlayers: 8 },
      "at most 8 players can play",
    ],
  ];

  for (const [name, settings, reason] of invalid) {
    test(name, () => {
      assert.equal(reasonOf(settings), reason);
    });
  }
});

test("the settings passed in stay as they were", () => {
  const settings = { ...Four, mainActions: [...Four.mainActions] };
  const before = { ...settings, mainActions: [...settings.mainActions] };
  validateGameSettings(settings);
  setSizesOf(settings);
  assert.deepEqual(settings, before);
});
