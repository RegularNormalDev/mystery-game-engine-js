// Cases C, V and I: prototype/deliverable5/interaction4/game/game-settings
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { Cases } from "../support/cases.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { GuessingResponseAction } from "../../src/action/guessing-response.ts";
import {
  completeGame,
  engineRegistry,
  setSizesOf,
  validateGameSettings,
  validateRegistry,
} from "../../src/game/game-settings.ts";
import { SequentialMainTurn } from "../../src/turn/sequential-main-turn.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { Four, Guess1 } from "../support/games.ts";
import { registryWith } from "../support/registries.ts";
import { Ask, Dare } from "../support/made-up-actions.ts";
import { copyOf } from "../../src/shared/copy.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSettings, Registry } from "../../src/game/game-settings.ts";

const reasonOf = (settings: GameSettings) =>
  invalidReason(validateGameSettings(settings));
const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
const sizesOfFour = {
  globalSize: 10,
  finalAnswerSetSize: 2,
  playerCount: 4,
  playerSetSize: 2,
};

describe("the complete game and its sizes", () => {
  test("C1 2 items for each of 4 players, 2 in the Final Answer Set: 10", () => {
    assert.deepEqual(setSizesOf(Four), sizesOfFour);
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
    assert.equal(Four.botCount, 0);
    assert.equal(Four.chosenPositions, null);
    assert.deepEqual(Four.timeLimits, createTimeLimits());
    assert.equal(Four.mainTurnLimit, null);
    assert.equal(Four.showSetsAtEnd, false);
  });

  test("C6 a bot counts as a player", () => {
    const settings = { ...completeGame(["a"]), botCount: 3 };
    assert.deepEqual(setSizesOf(settings), sizesOfFour);
  });

  test("C7 the guess tutorial is the smallest game", () => {
    assert.deepEqual(setSizesOf(Guess1), {
      globalSize: 3,
      finalAnswerSetSize: 1,
      playerCount: 2,
      playerSetSize: 1,
    });
  });

  test("C8 the registry has every main action and turn type of the Engine", () => {
    const { mainActions, turnTypes } = engineRegistry();
    assert.deepEqual(
      mainActions.map(({ name, requires }) => [name, requires?.name]),
      [
        ["GuessAction", "GuessingResponseAction"],
        ["FinalAnswerAction", undefined],
      ],
    );
    assert.deepEqual(
      turnTypes.map(({ name }) => name),
      ["SequentialMainTurn"],
    );
  });
});

describe("valid settings", () => {
  const withBots = (botCount: number): GameSettings => ({
    ...completeGame(["a"]),
    botCount,
  });
  const valid: Cases<[name: string, settings: GameSettings]> = [
    ...[2, 3, 4, 5, 6, 7, 8].map((count): [string, GameSettings] => [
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
    ["V6 the guess tutorial", Guess1],
    ["V6 the guess tutorial at 2", { ...Guess1, chosenPositions: [2] }],
    ["V7 only a new action", { ...Guess1, mainActions: [Ask] }],
    [
      "V7 the guess and a new action",
      { ...Guess1, mainActions: [GuessAction, Ask] },
    ],
    [
      "V8 a player of the client who never gets to act",
      { ...Guess1, mainActions: [FinalAnswerAction], chosenPositions: [2] },
    ],
    ...[1, 2, 3, 4, 5, 6, 7].map((botCount): [string, GameSettings] => [
      `V9 1 ID and ${botCount} bots`,
      withBots(botCount),
    ]),
    [
      "V10 friends and bots in one game",
      { ...completeGame(["a", "b"]), botCount: 2, chosenPositions: [4, 1] },
    ],
    ["V11 a limit of main turns", { ...Four, mainTurnLimit: 6 }],
    [
      "V12 every item is in a set",
      {
        ...completeGame(["a", "b"]),
        globalSize: 6,
        finalAnswerSetSize: 4,
        playerSetSize: 1,
      },
    ],
    [
      "V13 two main actions that require the same chained action",
      { ...Four, mainActions: [...Four.mainActions, Ask, Dare] },
    ],
  ];

  for (const [name, settings] of valid) {
    test(name, () => {
      assert.deepEqual(validateGameSettings(settings), { status: "Valid" });
    });
  }

  test("V14 the registry of the Engine, also with the actions of a client", () => {
    for (const registry of [engineRegistry(), registryWith(Ask, Dare)]) {
      assert.deepEqual(validateRegistry(registry), { status: "Valid" });
    }
  });
});

describe("invalid input", () => {
  const askWithout = (property: string) =>
    Object.fromEntries(
      Object.entries(Ask).filter(([name]) => name !== property),
    );
  const AskWithoutOutcome = askWithout("outcomeOf");
  const AskWithoutName = askWithout("name");
  const fewItems = {
    ...completeGame(["a", "b"]),
    finalAnswerSetSize: 4,
    playerSetSize: 1,
    globalSize: 5,
  };
  const invalid: Cases<[name: string, settings: GameSettings, reason: string]> =
    [
      ["I1 one player", completeGame(["a"]), "at least 2 players are needed"],
      ["I2 nine players", completeGame(ids), "at most 8 players can play"],
      [
        "I2 one player and eight bots",
        { ...completeGame(["a"]), botCount: 8 },
        "at most 8 players can play",
      ],
      ["I3 a repeated ID", completeGame(["a", "b", "a"]), "repeated player ID"],
      [
        "I4 sets that do not fit",
        { ...Four, finalAnswerSetSize: 3, globalSize: 10 },
        "not enough items for every set",
      ],
      ["I4 one item too few", fewItems, "not enough items for every set"],
      [
        "I5 no main action",
        { ...Four, mainActions: [] },
        "at least one main action is needed",
      ],
      [
        "I6 only guesses and no limit: nobody can end it",
        { ...Four, mainActions: [GuessAction] },
        "without a limit of main turns, some main action must be able to end the match",
      ],
      [
        "I7 an incomplete new action",
        // @ts-expect-error -- a client without a compiler can leave out a function
        { ...Four, mainActions: [...Four.mainActions, AskWithoutOutcome] },
        "the main action is incomplete",
      ],
      [
        "I8 a chained action as a main action",
        // @ts-expect-error -- the types refuse a chained kind, and so must the check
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
      [
        "I10 no turn type",
        // @ts-expect-error -- the types ask for one, and so must the check
        { ...Four, turnType: null },
        "a turn type is needed",
      ],
      [
        "I11 only bots",
        { ...completeGame([]), botCount: 4 },
        "at least one player of the client is needed",
      ],
      [
        "I12 a negative number of bots",
        { ...Four, botCount: -1 },
        "the number of bots must be 0 or more",
      ],
      [
        "I13 a player of the client without a position",
        { ...Four, chosenPositions: [1, 2, 3] },
        "each player of the client needs a position",
      ],
      [
        "I14 a repeated position",
        { ...Four, chosenPositions: [1, 2, 2, 4] },
        "repeated position",
      ],
      [
        "I15 a position after the last one",
        { ...Four, chosenPositions: [1, 2, 3, 5] },
        "a position goes from 1 to the number of players",
      ],
      [
        "I15 a position of 0",
        { ...Four, chosenPositions: [0, 1, 2, 3] },
        "a position goes from 1 to the number of players",
      ],
      [
        "I16 no main turn",
        { ...Guess1, mainTurnLimit: 0 },
        "a game has at least 1 main turn",
      ],
      [
        "I17 a new action without its name",
        // @ts-expect-error -- a client without a compiler can leave out the name
        { ...Four, mainActions: [...Four.mainActions, AskWithoutName] },
        "the main action is incomplete",
      ],
      [
        "I18 two new actions with the same name",
        {
          ...Four,
          mainActions: [...Four.mainActions, Ask, { ...Dare, name: "Ask" }],
        },
        "repeated name of a main action",
      ],
      [
        "I18 the same action twice",
        { ...Four, mainActions: [...Four.mainActions, GuessAction] },
        "repeated name of a main action",
      ],
    ];

  for (const [name, settings, reason] of invalid) {
    test(name, () => {
      assert.equal(reasonOf(settings), reason);
    });
  }

  const invalidRegistries: Cases<
    [name: string, registry: Registry, reason: string]
  > = [
    [
      "I19 the same action twice",
      registryWith(Ask, Ask),
      "repeated name of a main action",
    ],
    [
      "I19 no main action",
      { ...engineRegistry(), mainActions: [] },
      "at least one main action is needed",
    ],
    [
      "I19 an incomplete action",
      // @ts-expect-error -- a client without a compiler can leave out a function
      registryWith(AskWithoutOutcome),
      "the main action is incomplete",
    ],
    [
      "I20 the same turn type twice",
      {
        ...engineRegistry(),
        turnTypes: [SequentialMainTurn, SequentialMainTurn],
      },
      "repeated name of a turn type",
    ],
  ];

  for (const [name, registry, reason] of invalidRegistries) {
    test(`${name} in the registry`, () => {
      assert.equal(invalidReason(validateRegistry(registry)), reason);
    });
  }
});

test("the settings passed in stay as they were", () => {
  const settings = { ...Four, chosenPositions: [4, 3, 2, 1] };
  const before = copyOf(settings);
  validateGameSettings(settings);
  setSizesOf(settings);
  assert.deepEqual(settings, before);
});
