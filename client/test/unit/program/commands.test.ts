import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { AlwaysLowest } from "mystery-game-engine";
import type { RandomState } from "mystery-game-engine";

import { runCommand } from "../../../src/program/commands.ts";
import { makeContext } from "../../support/menu-session.ts";
import { FakeTerminal } from "../../support/fake-terminal.ts";
import { defaultOptions } from "../../../src/shared/command-line/arguments.ts";
import type {
  CommandLine,
  CommandOptions,
  SizeOptions,
} from "../../../src/shared/command-line/arguments.ts";
import type { Answer } from "../../../src/shared/terminal/key-terminal.ts";
import { itemAt } from "../../support/item-at.ts";

// With AlwaysLowest as the seed, the Final Answer Set is the first items of
// the global set and every bot picks it too.
async function runLine(
  commandLine: CommandLine,
  replies: readonly Answer[] = [],
  seed: RandomState = AlwaysLowest,
): Promise<FakeTerminal> {
  const terminal = new FakeTerminal(replies);
  await runCommand(commandLine, makeContext(seed, terminal));
  return terminal;
}

function run(
  command: string,
  options: Partial<CommandOptions>,
  replies?: readonly Answer[],
  seed?: RandomState,
): Promise<FakeTerminal> {
  const all = { ...defaultOptions(), ...options };
  return runLine({ command, options: all }, replies, seed);
}

/** The sizes of scale are lists. */
function runScale(
  options: SizeOptions<readonly number[]>,
  flow: string,
): Promise<FakeTerminal> {
  const all = { ...defaultOptions(), ...options, flow };
  return runLine({ command: "scale", options: all });
}

describe("scenario", () => {
  test("a correct client answer wins", async () => {
    const { lines } = await run("scenario", {});
    assert.ok(lines.includes("Client (player 1): Winner"));
    assert.ok(lines.includes("Winner: player 1"));
  });

  test("invalid settings show the engine's reason", async () => {
    const { lines } = await run("scenario", {
      global: 5,
      "final-answer-set": 5,
    });
    assert.ok(lines.includes("Reason: not enough items for every set"));
  });

  test("an invalid answer shows the engine's reason", async () => {
    const { lines } = await run("scenario", { answer: "duplicate" });
    assert.ok(lines.includes("Reason: duplicate item"));
  });
});

describe("scale", () => {
  test("prints one row per combination, invalid rows kept", async () => {
    const sizes = {
      global: [5],
      "final-answer-set": [2, 5],
      players: [2],
      "player-set": [1],
    };
    const { lines } = await runScale(sizes, "final-answer");
    assert.equal(lines.filter((line) => /^5\s/.test(line)).length, 2);
    assert.ok(
      lines.some((line) => line.endsWith("not enough items for every set")),
    );
  });
});

const oneItem = { "final-answer-set": 1, players: 2 };
const threePlayers = { "final-answer-set": 1, players: 3 };

// Seeds found by playing these settings: with 2 players and the seed 16, the
// Final Answer Set is 7, the client (player 2) holds 2, and the bot at 1
// guesses 2. With 3 players and the seed 32, the bot guesses the item of
// player 3, 5, so the client can skip.
const GUESSING_CLIENT_ITEM = 16;
const GUESSING_ITEM_OF_PLAYER_3 = 32;

describe("guessing scenario", () => {
  const guessing = (options: Partial<CommandOptions>) =>
    run(
      "scenario",
      { flow: "guessing-response", ...oneItem, ...options },
      [],
      GUESSING_CLIENT_ITEM,
    );

  test("shows the sets, the guess and who showed", async () => {
    const { lines } = await guessing({});
    assert.ok(lines.includes("Final Answer Set: 7"));
    assert.ok(lines.includes("Player 2 set: 2"));
    assert.ok(lines.includes("Guess: 2"));
    assert.ok(lines.includes("Shown: 2 by player 2"));
  });

  test("a skip with a match shows the engine's reason", async () => {
    const { lines } = await guessing({ response: "skip" });
    assert.ok(lines.includes("Reason: a matching item must be shown"));
  });

  test("an item outside the sets shows the engine's reason", async () => {
    const { lines } = await guessing({ response: "outside" });
    assert.ok(lines.includes("Reason: only a matching item can be shown"));
  });

  test("scale prints one row per combination", async () => {
    const sizes = {
      global: [6],
      "final-answer-set": [2],
      players: [2],
      "player-set": [1, 4],
    };
    const { lines } = await runScale(sizes, "guessing-response");
    assert.match(itemAt(lines, 1), /^6\s+2\s+2\s+1\s+Completed\s+-\s+-$/);
    assert.match(itemAt(lines, 2), /Invalid.*not enough items for every set/);
  });

  test("an unknown response or flow is a usage error", async () => {
    await assert.rejects(guessing({ response: "lie" }), {
      message: 'unknown response "lie": expected one of valid, skip, outside',
    });
    await assert.rejects(guessing({ flow: "race" }), {
      message:
        'unknown flow "race": expected one of final-answer, guessing-response',
    });
  });
});

describe("play-final-answer", () => {
  test("says which player the client is", async () => {
    const { lines } = await run("play-final-answer", {}, []);
    assert.ok(lines.includes("Pick 3 items. You are player 1 of 4."));
  });

  test("reminds the Global Item Set, not again after a refusal", async () => {
    const { lines, prompts } = await run("play-final-answer", {}, ["1 1 2"]);
    const reminders = lines.filter((line) => line.startsWith("Global Item"));
    assert.equal(prompts.length, 2);
    assert.equal(reminders.length, 1);
    assert.equal(lines[lines.indexOf(itemAt(reminders, 0)) - 1], "");
    assert.equal(lines[lines.indexOf(itemAt(reminders, 0)) + 1], "");
  });

  test("a correct answer wins at once", async () => {
    const { lines } = await run("play-final-answer", {}, ["1 2 3"]);
    assert.ok(lines.includes("Player 1 answers 1 2 3: Winner"));
    assert.ok(lines.includes("Winner: player 1"));
  });

  test("an invalid answer is explained and asked again", async () => {
    const { lines, prompts } = await run("play-final-answer", {}, [
      "1 1 2",
      "3 2 1",
    ]);
    assert.ok(
      lines.includes("Invalid final answer: duplicate item. Try again."),
    );
    assert.equal(prompts.length, 2);
    assert.ok(lines.includes("Winner: player 1"));
    const refused = lines.indexOf(
      "Invalid final answer: duplicate item. Try again.",
    );
    assert.ok(
      !lines.slice(refused).some((line) => line.startsWith("Global Item Set")),
    );
  });

  test("words that are not numbers are asked again", async () => {
    const { lines } = await run("play-final-answer", {}, ["one two", "1 2 3"]);
    assert.ok(lines.includes("Enter whole numbers separated by spaces."));
  });

  test("an incorrect answer lets the bots play, with one winner", async () => {
    const { lines } = await run("play-final-answer", {}, ["4 5 6"]);
    assert.ok(lines.includes("Player 1 answers 4 5 6: Eliminated"));
    assert.ok(lines.includes("Player 2 answers 1 2 3: Winner"));
    assert.equal(lines.filter((line) => line.startsWith("Winner:")).length, 1);
  });

  test("the last player left wins without answering", async () => {
    const { lines } = await run("play-final-answer", { players: 2 }, ["4 5 6"]);
    assert.ok(
      lines.includes(
        "Player 2 is the last player left and wins without answering.",
      ),
    );
  });

  test("invalid settings stop before the match", async () => {
    const { lines, prompts } = await run("play-final-answer", { players: 1 });
    assert.ok(lines.includes("Cannot play: at least 2 players are needed"));
    assert.equal(prompts.length, 0);
  });

  test("the end of input stops the game", async () => {
    const { lines } = await run("play-final-answer", {}, []);
    assert.ok(lines.includes("No answer: the match stopped."));
  });
});

describe("play-guessing-response", () => {
  const play = (
    options: Partial<CommandOptions>,
    replies: readonly Answer[],
    seed?: number,
  ) => run("play-guessing-response", options, replies, seed);
  const playOne = (replies: readonly Answer[]) =>
    play(oneItem, replies, GUESSING_CLIENT_ITEM);

  test("a refused response is explained and asked again", async () => {
    const { lines, prompts } = await playOne(["skip", "2"]);
    assert.ok(lines.includes("You are player 2 of 2. Your Player Set: 2"));
    assert.ok(lines.includes("Guess: 2"));
    assert.ok(
      lines.includes(
        "Invalid response: a matching item must be shown. Try again.",
      ),
    );
    assert.ok(lines.includes("Player 2 shows 2"));
    assert.ok(lines.includes("Shown: 2 by player 2"));
    assert.equal(prompts.length, 2);
  });

  test("anything but an item or skip is asked again", async () => {
    const { lines } = await playOne(["one two", "2"]);
    assert.ok(lines.includes("Enter one item number, or skip."));
    assert.ok(lines.includes("Player 2 shows 2"));
  });

  test("what another player shows stays hidden from the client", async () => {
    const { lines } = await play(
      threePlayers,
      ["skip"],
      GUESSING_ITEM_OF_PLAYER_3,
    );
    assert.ok(lines.includes("Player 2 skips"));
    assert.ok(lines.includes("Player 3 shows an item"));
    assert.ok(lines.includes("Shown: a hidden item by player 3"));
  });

  test("the sets are revealed only when the game ends", async () => {
    const { lines } = await play(
      threePlayers,
      ["skip"],
      GUESSING_ITEM_OF_PLAYER_3,
    );
    const revealed = lines.indexOf("Player 3 set: 5");
    assert.ok(revealed > lines.indexOf("Player 2 skips"));
  });

  test("nothing is shown when everyone skips", async () => {
    const { lines } = await play(oneItem, ["skip"]);
    assert.ok(lines.includes("Shown: nothing, every player skipped"));
  });

  test("invalid settings stop before the game", async () => {
    const { lines, prompts } = await play({ "player-set": 6 }, []);
    assert.ok(lines.includes("Cannot play: not enough items for every set"));
    assert.equal(prompts.length, 0);
  });

  test("the end of input stops the game", async () => {
    const { lines } = await playOne([]);
    assert.ok(lines.includes("No response: the game stopped."));
  });
});

describe("help", () => {
  test("lists the commands", async () => {
    const { lines } = await run("help", {});
    for (const name of ["play-final-answer", "play-guessing-response"]) {
      assert.ok(lines.some((line) => line.trim().startsWith(name)));
    }
  });

  test("plain play is no longer a command", async () => {
    await assert.rejects(run("play", {}), {
      message: 'unknown command "play": type help for the commands',
    });
  });

  test("an unknown command points to help", async () => {
    await assert.rejects(run("jump", {}), {
      message: 'unknown command "jump": type help for the commands',
    });
  });
});

describe("help", () => {
  // A stream's write returns true, and a command's result is the exit code.
  test("returns no exit code, whatever print returns", async () => {
    const terminal = Object.assign(new FakeTerminal(), { print: () => true });

    const code = await runCommand(
      { command: "help", options: defaultOptions() },
      makeContext(AlwaysLowest, terminal),
    );

    assert.equal(code, undefined);
  });
});

describe("names every JavaScript object has", () => {
  const unknown: readonly (readonly [
    command: string,
    options: Partial<CommandOptions>,
    message: RegExp,
  ])[] = [
    ["constructor", {}, /unknown command/],
    ["toString", {}, /unknown command/],
    ["scenario", { flow: "constructor" }, /unknown flow/],
    ["scenario", { answer: "constructor" }, /unknown answer/],
    [
      "scenario",
      { flow: "guessing-response", response: "toString" },
      /unknown response/,
    ],
  ];
  for (const [command, options, message] of unknown) {
    test(`${command} ${JSON.stringify(options)} is refused`, async () => {
      await assert.rejects(run(command, options), message);
    });
  }

  test("a subset kind of that name is shown as written", async () => {
    const { lines } = await run("partition", {
      subsets: "constructor:1",
      find: "",
    });

    assert.ok(lines.includes("Subset constructor: 1"), lines.join("\n"));
  });
});
