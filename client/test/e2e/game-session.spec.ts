// Evidence that the engine's game-session cases hold from the client side.
// Every play-* command is one GameSession, so each test is a story: one or
// more games that show several cases, named by all their IDs, with the output
// attached. The sizes are those of the spec: 10 items, a Final Answer Set of
// 2, 3 players holding 2 each.
//
// Not reachable from a client, and covered by the engine tests: S2 (the fixed
// random states), S3 (a client cannot change the settings of a running game),
// S4 (positionOfPlayer), S7, B6 to B8 (200 games each), M5, G10, I7 and I8
// (made-up actions), V4, V7 and C1 to C3 (copies, and the random state in a
// view), B3, B4 and B5 (no option for a limit of main turns), T4, T6 and T9
// (exact times a real clock cannot hit), V2 (only the animated terminal shows
// who acted before you), G6 to G8 and G11 to G13 (tutorial settings the client
// does not offer), B1 and B9 (they need a bot to answer at a given moment),
// I2, I5 and I6 (the client only sends a move when it is its own player's
// turn, and never after the game is over), M1 (bots answer the client's
// guess at once, so it never sees its own sub turn open), V1 and G4 (the
// client does not print the allowed moves), and T3 (a move typed after the
// time ended is not sent, so the engine never refuses it).
import { expect, test } from "@playwright/test";

import {
  dealOf,
  firstHeld,
  playGame,
  playGames,
  playOnTheClock,
  specMatch,
  thirdShowsYourGuess,
} from "./games.ts";
import { countLines, firstMatch } from "./run-cli.ts";
import { itemAt } from "../support/item-at.ts";

const match = (seed: string, position: string) => specMatch(seed, position);

test.describe("game-session: start", () => {
  test("S1 S5 S6 I1 I9 a session starts from the seed, at the chosen position", async () => {
    const [first, again, badSeed, alone] = await playGames([
      { args: match("7", "2") },
      { args: match("7", "2") },
      { args: match("0", "2") },
      { args: [...match("7", "1"), "--players", "1"] },
    ]);
    expect(alone).toContain("Cannot play: at least 2 players are needed");
    expect(first).toContain("You are player 2 of 3.");
    expect(first).toContain("Your Player Set: ");
    expect(first).toContain("Shown to you: nothing yet");
    expect(again).toBe(first);
    expect(badSeed).toContain(
      "Cannot play: the seed must be a whole number from 1 to 2147483646",
    );
  });

  test("M6 I3 invalid moves first change nothing: the same game follows", async () => {
    const valid = "guess 1 2\nskip\nskip\n";
    const [direct, refusedFirst] = await playGames([
      { args: match("7", "1"), input: valid },
      { args: match("7", "1"), input: `guess\nguess 3 99\n${valid}` },
    ]);
    const turns = (stdout: string) =>
      stdout.split("\n").filter((line) => line.startsWith("Player "));
    expect(refusedFirst).toContain(
      "Invalid move: item is not in the global item set. Try again.",
    );
    expect(turns(refusedFirst)).toEqual(turns(direct));
  });
});

test.describe("game-session: moves and views", () => {
  test("M2 V3 I4 a guess, and what each player sees of it", async () => {
    const { game, shown } = await thirdShowsYourGuess();
    // Seed 1: player 1 guesses 2 4; player 2 holds neither, player 3 holds 4.
    const [second, third, guesser] = await playGames([
      { args: match("1", "2"), input: "3\nskip\n" },
      { args: match("1", "3"), input: "4\n" },
      game,
    ]);
    expect(second).toContain(
      "Invalid move: no matching item: the response must be Skip. Try again.",
    );
    expect(second).toMatch(
      /^Player 1 guesses 2 4: player 2 skips, player 3 shows an item$/m,
    );
    const showed = "Player 1 guesses 2 4: player 2 skips, player 3 shows 4\n";
    expect(third).toContain(showed);
    // The turn is finished, and player 2 has the next main turn.
    const next = third.slice(third.indexOf(showed) + showed.length);
    expect(firstMatch(next, /^Player \d/m)).toBe("Player 2");
    expect(guesser).toContain(`: player 2 skips, player 3 shows ${shown}`);
  });

  test("M3 M4 B2 V5 a Final Answer ends the game, and nobody moves after it", async () => {
    const { finalAnswerSet, held } = await dealOf(match("7", "1"));
    const [won, lost] = await playGames([
      { args: match("7", "1"), input: `answer ${finalAnswerSet.join(" ")}\n` },
      { args: match("7", "1"), input: `answer ${itemAt(held, 1).join(" ")}\n` },
    ]);
    expect(won).toMatch(/^Player 1 answers [\d ]+: Won$/m);
    expect(won).toContain("Winner: player 1");
    expect(lost).toMatch(/^Player 1 answers [\d ]+: Lost$/m);
    // Seed 7: player 2's Final Answer is incorrect too, so player 3 wins.
    expect(lost).toMatch(/^Player 2 answers [\d ]+: Lost$/m);
    expect(lost).toMatch(/^Winner: player 3$/m);
    for (const stdout of [won, lost]) {
      expect(countLines(stdout, /Your turn/)).toBe(1);
      expect(stdout).not.toContain("Player 2 set:");
    }
  });
});

test.describe("game-session: tutorials", () => {
  test("G1 G2 G3 V6 the guess tutorial, in the smallest game, shows every set at the end", async () => {
    const smallest = [
      ...["play-guess", "--seed", "7", "--players", "2"],
      ...["--player-set", "1", "--final-answer-set", "1", "--global", "3"],
    ];
    const { finalAnswerSet, held } = await dealOf(smallest);
    const [shown, skipped] = await playGames([
      { args: smallest, input: `${firstHeld(held, 2)}\n` },
      { args: smallest, input: `${finalAnswerSet[0]}\n` },
    ]);
    expect(shown).toContain("You are player 1 of 2.");
    expect(shown).toContain(`Player 2 shows ${firstHeld(held, 2)}`);
    // The sets are hidden while you guess, and shown once the game is over.
    expect(
      shown.indexOf(`Player 2 set: ${firstHeld(held, 2)}`),
    ).toBeGreaterThan(shown.indexOf("Your guess"));
    expect(shown.slice(0, shown.indexOf("Your guess"))).not.toContain(
      "Player 2 set:",
    );
    expect(skipped).toContain("Shown: nothing, every player skipped");
    expect(skipped).not.toContain("Winner");
  });

  test("G5 G9 in the guessing response tutorial the bot guesses first, and the game ends after the responses", async () => {
    const stdout = await playGame(
      ["play-guessing-response", "--seed", "7", "--players", "4"],
      "skip\n",
    );
    expect(stdout).toContain("You are player 2 of 4.");
    expect(stdout.indexOf("Guess: ")).toBeLessThan(
      stdout.indexOf("Your response"),
    );
    expect(stdout).toContain("Player 3 skips\nPlayer 4 skips");
    expect(stdout).toContain("Final Answer Set: ");
  });
});

test.describe("game-session: time", () => {
  test("T8 with no time limit, waiting changes nothing", async () => {
    const stdout = await playOnTheClock(match("7", "1"), [
      { after: "Your turn", wait: 2000, line: "guess 1 2" },
    ]);
    expect(stdout).not.toContain("Time is up");
    expect(stdout).toMatch(/^Player 1 guesses 1 2: /m);
  });

  test("T1 T2 T5 T7 the time limits, on the real clock", async () => {
    // Seed 12: player 1 guesses 6 2, and player 2 holds 2.
    const late = await playOnTheClock(
      [...match("7", "1"), "--turn-time", "1"],
      [{ after: "You have 1 seconds.", wait: 2000, line: "guess 1 2" }],
    );
    expect(late).toContain("You have 1 seconds.");
    expect(late).toContain(
      "Time is up: your move came too late and was not sent.",
    );
    expect(late).toContain("Player 1 ran out of time and lost the turn.");
    const answered = await playOnTheClock(
      [...match("12", "2"), "--response-time", "1"],
      [{ after: "You have 1 seconds.", wait: 2000, line: "skip" }],
    );
    expect(answered).toMatch(/^Player 1 guesses 6 2: player 2 shows 2$/m);
    const inTime = await playOnTheClock(
      [...match("7", "1"), "--turn-time", "30"],
      [{ after: "You have 30 seconds.", wait: 0, line: "guess 1 2" }],
    );
    expect(inTime).toMatch(/^Player 1 guesses 1 2: /m);
  });
});
