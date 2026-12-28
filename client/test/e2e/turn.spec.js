// Evidence that the engine's turn cases hold from the client side. Each test
// is a story: one or more games of play-match that show several cases, named
// by all their IDs, with the output attached. The sizes are those of the
// spec: 10 items, a Final Answer Set of 2, 3 players holding 2 each.
//
// Not reachable from a client, and covered by the engine tests: T1 to T5,
// T11 and T12 (a made-up turn type), T9 and T13 (the fixed random states and
// the same match twice), L3 (no limits: the default every other game shows),
// I1, I2, I4 and I5 (the client only sends a move when it is its own
// player's turn) and P1. Every case of main-turn and sub-turn uses made-up
// actions; the guess evidence shows the same rules with a real one.
import { expect, test } from "@playwright/test";

import { playGames, playOnTheClock, specMatch } from "./games.js";

const match = (seed, position) => specMatch(seed, position);

test.describe("turn: play", () => {
  test("T6 T7 T8 I3 the main turn waits for the responses to a guess", async () => {
    // Seed 12: player 1 guesses 6 2, and player 2 holds 2.
    // Seed 1: player 1 guesses 2 4, which player 2 does not hold.
    const [shows, skips] = await playGames([
      { args: match("12", "2"), input: "skip\n2\n" },
      { args: match("1", "2"), input: "skip\n" },
    ]);
    expect(shows).toContain("Player 1 guesses 6 2. You have to respond.");
    expect(shows).toContain(
      "Invalid move: a matching item must be shown. Try again.",
    );
    expect(shows).toMatch(/^Player 1 guesses 6 2: player 2 shows 2$/m);
    expect(shows.lastIndexOf("Your turn")).toBeGreaterThan(
      shows.indexOf("player 2 shows 2"),
    );
    expect(skips).toMatch(
      /^Player 1 guesses 2 4: player 2 skips, player 3 shows an item$/m,
    );
  });

  test("T10 L1 L2 L4 L5 a turn and a response each have their time limit", async () => {
    const [mainOnly, both] = await playGames([
      { args: ["settings", "--turn-time", "30"] },
      { args: ["settings", "--turn-time", "30", "--response-time", "10"] },
    ]);
    expect(mainOnly).toContain(
      "Time limits: main turn fast · 30 seconds, response fast · 30 seconds",
    );
    expect(both).toContain("response 10 seconds");
    // Seed 1: player 1 guesses 2 4, which player 2 does not hold.
    const stdout = await playOnTheClock(
      [...match("1", "2"), "--turn-time", "30", "--response-time", "1"],
      [{ after: "You have 1 seconds.", wait: 2000, line: "skip" }],
    );
    expect(stdout).toContain(
      "You have 1 seconds.\nYour response (an item to show, or skip):",
    );
    expect(stdout).toMatch(
      /^Player 1 guesses 2 4: player 2 skips, player 3 shows an item$/m,
    );
    expect(stdout).toContain(
      "You have 30 seconds.\nYour turn (guess <items>, or answer <items>):",
    );
  });
});
