// Evidence that the engine's game-settings cases hold from the client side.
// Each test is a story: one or more `settings` commands (or tutorial games)
// that show several cases, named by all their IDs. `settings` prints every
// block of the game play-match would play, then the engine's verdict.
//
// Not reachable from a client, and covered by the engine tests: C1 to C3 and
// C6 (the client always gives a Global Item Set size, so the engine never
// works it out), C5 (the client always fills the other seats with bots), I3
// and V1 (the client is one player ID; V9, with bots, is shown), V3, V4, V7 and I5 to I8
// (made-up main actions), V8, V10, I11, I13 and I14 (positions chosen for
// several players of the client), V11 and I16 (no option for a limit of main
// turns) and I10 (no option for the turn type).
import { expect, test } from "@playwright/test";

import { playGames } from "./games.ts";

const settings = (...args: readonly string[]) => ({
  args: ["settings", ...args],
});
const VALID = "Settings: valid";

test.describe("game-settings: settings", () => {
  test("V5 time limits of 30 seconds for a main turn and 10 for a response are valid", async () => {
    const [limits] = await playGames([
      settings("--turn-time", "30", "--response-time", "10"),
    ]);
    expect(limits).toContain(
      "Time limits: main turn fast · 30 seconds, response 10 seconds",
    );
    expect(limits).toContain(VALID);
  });

  test("C4 C7 V9 V12 the sizes, and you with 1 to 7 bots, are accepted", async () => {
    const players = [2, 3, 4, 5, 6, 7, 8].map((count) =>
      settings("--players", String(count), "--global", "20"),
    );
    const played = await playGames([
      ...players,
      settings(...smallest()),
      settings(...everyItemDealt()),
      {
        args: ["play-match", "--seed", "7", "--position", "1", ...smallest()],
      },
      {
        args: ["play-match", "--seed", "7", "--position", "1", ...withSpare()],
      },
    ]);
    const outputs: string[] = [...played];
    // The welcome of play-match gives the sizes the engine works out.
    const welcome = outputs.pop();
    const smallestWelcome = outputs.pop();
    expect(smallestWelcome).toContain(
      "A mystery hides in the Global Item Set of 3 items: 1 of them form",
    );
    expect(smallestWelcome).toContain("2 players each hold");
    for (const stdout of outputs) {
      expect(stdout).toContain(VALID);
    }
    expect(outputs[6]).toContain("Players: 8, you and 7 bots");
    expect(welcome).toContain("The 4 left over form the Remaining Item Set");
  });

  test("I1 I2 I4 I9 I12 I15 settings the engine refuses give its reason", async () => {
    const refused: readonly (readonly [
      args: readonly string[],
      reason: string,
    ])[] = [
      [["--players", "1"], "at least 2 players are needed"],
      [["--players", "9"], "at most 8 players can play"],
      [
        ["--players", "4", "--player-set", "2"],
        "not enough items for every set",
      ],
      [["--turn-time", "0"], "a time limit must be more than 0"],
      [["--players", "0"], "the number of bots must be 0 or more"],
      [
        ["--players", "3", "--position", "4"],
        "a position goes from 1 to the number of players",
      ],
    ];
    const outputs = await playGames(refused.map(([args]) => settings(...args)));
    refused.forEach(([, reason], index) => {
      expect(outputs[index]).toContain(`Cannot play: ${reason}`);
    });
  });
});

test.describe("game-settings: tutorials", () => {
  test("V2 V6 a game of only Final Answers, and the guess tutorial at position 1 and 2, are valid", async () => {
    const [finalAnswers, guess, atTwo] = await playGames([
      { args: ["play-final-answer", "--seed", "7"], input: "4 5 6\n" },
      { args: ["play-guess", "--seed", "7"], input: "1 2 3\n" },
      { args: ["play-guessing-response", "--seed", "7"], input: "skip\n" },
    ]);
    expect(finalAnswers).toMatch(/^Winner: player \d$/m);
    expect(guess).toMatch(/^Shown: /m);
    expect(atTwo).toContain("You are player 2 of");
    for (const stdout of [guess, atTwo]) {
      expect(stdout).not.toContain("Cannot play");
      expect(stdout).toContain("Final Answer Set: ");
      expect(stdout).not.toMatch(/^Winner/m);
    }
  });
});

/** @returns 2 players, 1 item each, a Final Answer Set of 1, 3 items. */
function smallest(): readonly string[] {
  return sizes(2, 1, 1, 3);
}

/** @returns A Final Answer Set of 4 and 1 item each: nothing left over. */
function everyItemDealt(): readonly string[] {
  return sizes(2, 1, 4, 6);
}

/** @returns 4 players with 2 items, a Final Answer Set of 3, 15 items. */
function withSpare(): readonly string[] {
  return sizes(4, 2, 3, 15);
}

function sizes(
  players: number,
  playerSet: number,
  finalAnswerSet: number,
  global: number,
): readonly string[] {
  return [
    ...["--players", String(players), "--player-set", String(playerSet)],
    ...["--final-answer-set", String(finalAnswerSet)],
    ...["--global", String(global)],
  ];
}
