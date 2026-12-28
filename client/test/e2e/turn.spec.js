// Evidence that the engine's turn cases hold from the client side. The test
// is a story: a settings command and a game of play-match that show several
// cases, named by all their IDs, with the output attached.
//
// Not reachable from a client, and covered by the engine tests: every T case
// and I1 to I5 (the turn spec uses made-up turn types, Together and Waiting;
// the sequential-main-turn evidence shows the real one), L1 (the client
// always passes both limits to createTimeLimits), L3 (no limits: the default
// every other game shows) and P1. Every case of main-turn and sub-turn uses
// made-up actions; the guess evidence shows the same rules with a real one.
import { expect, test } from "@playwright/test";

import { playGames, playOnTheClock, specMatch } from "./games.js";

test.describe("turn: play", () => {
  test("L2 L4 L5 a main turn and a response each have their time limit", async () => {
    const [limits] = await playGames([
      { args: ["settings", "--turn-time", "30", "--response-time", "10"] },
    ]);
    expect(limits).toContain(
      "Time limits: main turn fast · 30 seconds, response 10 seconds",
    );
    // Seed 1: player 1 guesses 2 4, which player 2 does not hold.
    const stdout = await playOnTheClock(
      [...specMatch("1", "2"), "--turn-time", "30", "--response-time", "1"],
      [{ after: "You have 1 seconds.", wait: 2000, line: "skip" }],
    );
    expect(stdout).toContain(
      "You have 1 seconds.\nYour response (an item to show, or skip):",
    );
    expect(stdout).toContain(
      "You have 30 seconds.\nYour turn (guess <items>, or answer <items>):",
    );
  });
});
