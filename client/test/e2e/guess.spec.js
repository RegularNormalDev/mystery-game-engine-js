// Evidence that the engine's guess cases hold from the client side. The
// engine does not export acceptGuess, so no command checks one guess: each
// case is a game of play-guess (the guess tutorial, as player 1) or of
// play-match, and its output is attached to the report.
//
// The sizes are those of the spec's partitions: P (10 items, a Final Answer
// Set of 2, 3 players holding 2 each), P4 (P with a fourth player, so nothing
// is left over), Q (P with a Final Answer Set of 3) and S (the smallest
// game). The seed deals the items, so a first run reads the deal from the
// --debug line and the case then guesses the items it needs. Where a bot
// guesses, or a player is eliminated, a fixed seed plays the game the case
// needs. In P4 the client answers 1 2, which is wrong, and is eliminated, so
// the engine responds for it (M5 to M7, M9 and T10), whatever the positions.
//
// Not reachable from a client, and covered by the engine tests: T5 to T7
// (activeOrPassive, startMainAction and requiredActions are not exported),
// T18 (two deals that differ in one Player Set only: a seed deals the whole
// partition), T20 to T22 and T24 (the methods of GuessAction one by one, and
// the fixed random states, which the client cannot pass), M8 (the same) and
// P1 to P6 (asserts that a correct game never breaks).
import { expect, test } from "@playwright/test";

import { attachOutput } from "./evidence.js";
import { countLines, runCli } from "./run-cli.js";

const SEED = "7";
const sizes = (players, finalAnswerSet, global, playerSet = 2) => [
  ...["--players", String(players), "--player-set", String(playerSet)],
  ...["--final-answer-set", String(finalAnswerSet), "--global", String(global)],
];
const P = sizes(3, 2, 10);
const P4 = sizes(4, 2, 10);
const Q = sizes(3, 3, 10);
const S = sizes(2, 1, 3, 1);
// The client answers wrong first, and the engine responds for it from then on.
const ELIMINATED = "answer 1 2\n";

/**
 * @typedef {object} Deal
 * @property {number[]} finalAnswerSet
 * @property {number[][]} held The Player Set of each position, from index 1.
 * @property {number[]} remaining
 */

/**
 * @param {string} command play-guess or play-match.
 * @param {string[]} settings
 * @param {string} input Typed lines, each ending with a newline.
 * @param {string} [seed]
 * @returns {Promise<{ stdout: string, stderr: string }>}
 */
function play(command, settings, input, seed = SEED) {
  const args = [command, "--seed", seed, ...settings, "--debug"];
  return runCli(
    command === "play-match" ? [...args, "--position", "1"] : args,
    input,
  );
}

/**
 * The items the game of these settings deals, from its play.start line.
 *
 * @param {string[]} settings
 * @returns {Promise<Deal>}
 */
async function dealOf(settings) {
  const { stderr } = await play("play-guess", settings, "");
  const start = stderr
    .split("\n")
    .filter(Boolean)
    .map((text) => JSON.parse(text))
    .find(({ event }) => event === "play.start");
  const itemsOf = (kind) =>
    start.subsets.filter((subset) => subset.kind === kind);
  const held = [];
  for (const { items, ownerPosition } of itemsOf("PlayerSet")) {
    held[ownerPosition] = items;
  }
  const [{ items: finalAnswerSet }] = itemsOf("FinalAnswerSet");
  return { finalAnswerSet, held, remaining: start.remainingItemSet };
}

/**
 * Plays one guess as player 1, then attaches the output.
 *
 * @param {string} command
 * @param {string[]} settings
 * @param {number[]} guess
 * @returns {Promise<string>} What the game printed.
 */
async function guessAndAttach(command, settings, guess) {
  const word = command === "play-match" ? "guess " : "";
  const { stdout } = await play(
    command,
    settings,
    `${word}${guess.join(" ")}\n`,
  );
  await attachOutput(stdout);
  return stdout;
}

/**
 * Plays a fixed game of play-match and attaches the output.
 *
 * @param {string} seed
 * @param {string[]} settings Sizes and the client's position.
 * @param {string} input
 * @returns {Promise<string>}
 */
async function fixedGame(seed, settings, input) {
  const args = ["play-match", "--seed", seed, ...settings];
  const { stdout } = await runCli(args, input);
  await attachOutput(stdout);
  return stdout;
}

const line = (text) => new RegExp(`^${text}$`, "m");
const FIRST_GUESS = (items) => `Player 1 guesses ${items.join(" ")}`;

/**
 * Player 1 guesses the Final Answer Set in a match, which both others skip.
 *
 * @returns {Promise<string>}
 */
async function guessTheFinalAnswerSet() {
  const { finalAnswerSet } = await dealOf(P);
  const stdout = await guessAndAttach("play-match", P, finalAnswerSet);
  expect(stdout).toMatch(
    line(`${FIRST_GUESS(finalAnswerSet)}: player 2 skips, player 3 skips`),
  );
  return stdout;
}

test.describe("guess: results", () => {
  test("T1 a guess of items both other players hold is accepted", async () => {
    const { held } = await dealOf(P);
    const stdout = await guessAndAttach("play-guess", P, [
      held[2][0],
      held[3][0],
    ]);
    expect(stdout).not.toContain("Invalid guess");
    expect(stdout).toContain(`Player 2 shows ${held[2][0]}`);
  });

  test("T2 a guess of the guesser's own items, a bluff, is accepted", async () => {
    const { held } = await dealOf(P);
    const stdout = await guessAndAttach("play-guess", P, held[1]);
    expect(stdout).not.toContain("Invalid guess");
    expect(stdout).toContain("Shown: nothing, every player skipped");
  });

  test("T3 a guess of the Final Answer Set is accepted like any other", async () => {
    const { finalAnswerSet } = await dealOf(P);
    const stdout = await guessAndAttach("play-guess", P, finalAnswerSet);
    expect(stdout).not.toContain("Invalid guess");
    expect(stdout).toContain("Shown: nothing, every player skipped");
  });

  test("T4 the size of a guess follows the Final Answer Set", async () => {
    const { held, remaining } = await dealOf(Q);
    const guess = [held[2][0], held[3][0], remaining[0]];
    const stdout = await guessAndAttach("play-guess", Q, guess);
    expect(stdout).not.toContain("Invalid guess");
    expect(stdout).toContain(`Player 2 shows ${held[2][0]}`);
  });

  test("T8 the first player with a match shows, and the next is not asked", async () => {
    const { held } = await dealOf(P);
    const guess = [held[2][0], held[3][0]];
    const stdout = await guessAndAttach("play-match", P, guess);
    expect(stdout).toMatch(
      line(`${FIRST_GUESS(guess)}: player 2 shows ${guess[0]}`),
    );
  });

  test("T9 a player without a match skips, and the next shows", async () => {
    const { held, remaining } = await dealOf(P);
    const guess = [held[3][0], remaining[0]];
    const stdout = await guessAndAttach("play-match", P, guess);
    expect(stdout).toMatch(
      line(`${FIRST_GUESS(guess)}: player 2 skips, player 3 shows ${guess[0]}`),
    );
  });

  test("T10 the engine responds for an eliminated player", async () => {
    const stdout = await fixedGame("1", [...P4, "--position", "1"], ELIMINATED);
    expect(stdout).toContain("Player 1 answers 1 2: Lost");
    expect(stdout).toMatch(
      /^Player 3 guesses [\d ]+: player 4 skips, player 1 shows \d+$/m,
    );
  });

  test("T11 a guess of the Final Answer Set: everyone skips, nobody wins", async () => {
    const stdout = await guessTheFinalAnswerSet();
    expect(stdout).not.toContain("Winner: player 1");
  });

  test("T12 own items, the Remaining Item Set or a mix: everyone skips", async () => {
    const { held, remaining, finalAnswerSet } = await dealOf(P);
    const guesses = [held[1], remaining, [finalAnswerSet[0], held[1][0]]];
    for (const guess of guesses) {
      const stdout = await guessAndAttach("play-match", P, guess);
      expect(stdout).toMatch(
        line(`${FIRST_GUESS(guess)}: player 2 skips, player 3 skips`),
      );
    }
  });

  test("T13 the guesser sees the shown item", async () => {
    const { held, remaining } = await dealOf(P);
    const guess = [held[3][0], remaining[0]];
    const stdout = await guessAndAttach("play-match", P, guess);
    expect(stdout).toContain(`player 3 shows ${guess[0]}`);
  });

  test("T14 the player who showed sees the shown item", async () => {
    const stdout = await fixedGame("1", [...P, "--position", "3"], "4\n");
    expect(stdout).toMatch(
      /^Player 1 guesses [\d ]+: player 2 skips, player 3 shows 4$/m,
    );
  });

  test("T15 another player sees who showed, but the item is Hidden", async () => {
    const stdout = await fixedGame("1", [...P, "--position", "2"], "skip\n");
    expect(stdout).toMatch(
      /^Player 1 guesses [\d ]+: player 2 skips, player 3 shows an item$/m,
    );
  });

  test("T16 when nobody shows, everyone sees the same and nothing is Hidden", async () => {
    const asGuesser = await guessAndAttach(
      "play-match",
      P,
      (await dealOf(P)).finalAnswerSet,
    );
    const asResponder = await fixedGame(
      "2",
      [...P, "--position", "2"],
      "skip\n",
    );
    for (const stdout of [asGuesser, asResponder]) {
      expect(stdout).toMatch(
        /^Player 1 guesses [\d ]+: player 2 skips, player 3 skips$/m,
      );
      expect(stdout).not.toContain("shows an item");
    }
  });

  test("T17 with a Final Answer Set of 1, the item shown to another is Hidden", async () => {
    const settings = [...sizes(3, 1, 8), "--position", "2"];
    const stdout = await fixedGame("5", settings, "skip\n");
    expect(stdout).toMatch(
      /^Player 1 guesses \d+: player 2 skips, player 3 shows an item$/m,
    );
  });

  test("T19 in the smallest game, any one item is a guess", async () => {
    const { finalAnswerSet, held } = await dealOf(S);
    for (const guess of [finalAnswerSet, held[1], held[2]]) {
      const stdout = await guessAndAttach("play-guess", S, guess);
      expect(stdout).not.toContain("Invalid guess");
      expect(stdout).toMatch(/^Player 2 (skips|shows \d+)$/m);
    }
  });

  test("T23 a bot's guess holds as many different items as the Final Answer Set", async () => {
    const stdout = await fixedGame(SEED, [...Q, "--position", "2"], "");
    const [, items] = stdout.match(
      /^Player 1 guesses ([\d ]+)\. You have to respond\.$/m,
    );
    expect(new Set(items.split(" ")).size).toBe(3);
  });
});

/** The guess each invalid case types, its settings and the engine's reason. */
const INVALID = [
  ["I1", "an empty guess", P, "", "guess must not be empty"],
  ["I2", "a duplicate item", P, "3 3", "duplicate item"],
  [
    "I3",
    "an item outside the Global Item Set",
    P,
    "3 99",
    "item is not in the global item set",
  ],
  [
    "I4",
    "every item",
    P,
    "1 2 3 4 5 6 7 8 9 10",
    "guess must be smaller than the global item set",
  ],
  ["I5", "one item too few", P, "3", "size differs from the Final Answer Set"],
  [
    "I6",
    "one item too many",
    P,
    "3 4 7",
    "size differs from the Final Answer Set",
  ],
  [
    "I7",
    "2 items when the Final Answer Set has 3",
    Q,
    "3 7",
    "size differs from the Final Answer Set",
  ],
];

test.describe("guess: invalid input", () => {
  for (const [id, title, settings, guess, reason] of INVALID) {
    test(`${id} ${title} is refused and asked again`, async () => {
      const { finalAnswerSet } = await dealOf(settings);
      const input = `${guess}\n${finalAnswerSet.join(" ")}\n`;
      const { stdout } = await play("play-guess", settings, input);
      expect(stdout).toContain(`Invalid guess: ${reason}. Try again.`);
      expect(stdout).toContain("Shown: nothing, every player skipped");
      await attachOutput(stdout);
    });
  }

  test("I8 an invalid guess in a match asks nobody and keeps no turn", async () => {
    const { finalAnswerSet } = await dealOf(P);
    const input = `guess 3 99\nguess ${finalAnswerSet.join(" ")}\n`;
    const { stdout } = await play("play-match", P, input);
    expect(stdout).toContain(
      "Invalid move: item is not in the global item set. Try again.",
    );
    expect(countLines(stdout, /^Player 1 guesses /)).toBe(1);
    expect(stdout.indexOf("Player 1 guesses")).toBeGreaterThan(
      stdout.indexOf("Try again."),
    );
    await attachOutput(stdout);
  });

  test("I9 a Skip with a match, or an item that does not match, is refused", async () => {
    const stdout = await fixedGame(
      "12",
      [...P, "--position", "2"],
      "skip\n6\n2\n",
    );
    expect(stdout).toContain(
      "Invalid move: a matching item must be shown. Try again.",
    );
    expect(stdout).toContain(
      "Invalid move: only a matching item can be shown. Try again.",
    );
    expect(stdout).toMatch(/^Player 1 guesses [\d ]+: player 2 shows 2$/m);
  });
});

test.describe("guess: match", () => {
  test("M1 a guess starts a sub turn, and the next player must act", async () => {
    const stdout = await fixedGame("12", [...P, "--position", "2"], "");
    expect(stdout).toContain("Player 1 guesses 6 2. You have to respond.");
    expect(stdout).not.toMatch(/^Player 1 guesses 6 2:/m);
  });

  test("M2 a shown item ends the sub turn, the turn is kept and nobody is out", async () => {
    const stdout = await fixedGame("12", [...P, "--position", "2"], "2\n");
    expect(stdout).toMatch(/^Player 1 guesses 6 2: player 2 shows 2$/m);
    expect(stdout).not.toContain(": Lost");
    expect(stdout.lastIndexOf("Your turn")).toBeGreaterThan(
      stdout.indexOf("player 2 shows 2"),
    );
  });

  test("M3 a guess of the Final Answer Set: both skip, and the match goes on", async () => {
    const stdout = await guessTheFinalAnswerSet();
    expect(stdout).toMatch(/^Player 2 (guesses|answers) /m);
  });

  test("M5 the engine shows at once for an eliminated first responder", async () => {
    const stdout = await fixedGame("3", [...P4, "--position", "1"], ELIMINATED);
    expect(stdout).toMatch(/^Player 4 guesses [\d ]+: player 1 shows \d+$/m);
  });

  test("M6 the engine skips for an eliminated player, and the next must act", async () => {
    const stdout = await fixedGame("3", [...P4, "--position", "1"], ELIMINATED);
    expect(stdout).toMatch(
      /^Player 4 guesses [\d ]+: player 1 skips, player 2 shows an item$/m,
    );
  });

  test("M7 after a Skip, the engine shows for an eliminated player", async () => {
    const stdout = await fixedGame("1", [...P4, "--position", "1"], ELIMINATED);
    expect(stdout).toMatch(
      /^Player 3 guesses [\d ]+: player 4 skips, player 1 shows \d+$/m,
    );
  });

  test("M9 the engine responds for two eliminated players", async () => {
    const stdout = await fixedGame(
      "26",
      [...P4, "--position", "1"],
      ELIMINATED,
    );
    expect(stdout).toMatch(/^Player 2 answers [\d ]+: Lost$/m);
    expect(stdout).toMatch(
      /^Player 3 guesses [\d ]+: player 4 skips, player 1 skips, player 2 skips$/m,
    );
  });

  test("M16 in P4, the player after a show is not asked", async () => {
    const { held } = await dealOf(P4);
    const stdout = await guessAndAttach("play-match", P4, held[3]);
    expect(stdout).toMatch(
      line(
        `${FIRST_GUESS(held[3])}: player 2 skips, player 3 shows (${held[3].join("|")})`,
      ),
    );
  });

  test("M17 in P4, the last player shows after two Skips", async () => {
    const { held, finalAnswerSet } = await dealOf(P4);
    const guess = [held[4][0], finalAnswerSet[0]];
    const stdout = await guessAndAttach("play-match", P4, guess);
    expect(stdout).toMatch(
      line(
        `${FIRST_GUESS(guess)}: player 2 skips, player 3 skips, player 4 shows ${guess[0]}`,
      ),
    );
  });
});
