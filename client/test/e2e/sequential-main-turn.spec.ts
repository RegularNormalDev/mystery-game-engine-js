// Evidence that the engine's sequential-main-turn cases hold from the client
// side: the turns go around, the responses follow the order after the
// guesser, and the time runs out. Each test is a story: one or more games of
// play-match (or play-final-answer) that show several cases, named by all
// their IDs, with the output attached. P is the spec's partition: 10 items, a
// Final Answer Set of 2 and 2 items each; P4 has a fourth player.
//
// Not reachable from a client, and covered by the engine tests: N1 and N2
// (positionsAfter: the order of the responses leaves out the guesser), M12, M13,
// L2 to L4, R4 and R7 (they need the bots to move at a given moment), M15 and
// R6 (300 turns), R2 and R5 (the fixed random states, two matches), U1
// (advanceTurn), I1, I2, I5 and I6 (the client only sends a move when it is
// its own player's turn), I4 (a move typed after the time ended is not sent,
// so the engine never refuses it), and P1, P3 and P8 (asserts).
import { expect, test } from "@playwright/test";

import {
  dealOf,
  playGames,
  playOnTheClock,
  specMatch,
  thirdShowsYourGuess,
} from "./games.ts";
import { firstMatch } from "./run-cli.ts";

const match = (seed: string, players: number, position: string) =>
  specMatch(seed, position, players);
const ELIMINATED = "answer 1 2\n";

test.describe("sequential-main-turn: play", () => {
  test("M4 S1 S2 S3 S4 S5 S8 the turns go around, and responses follow the guesser", async () => {
    const { game, shown } = await thirdShowsYourGuess();
    // Seed 7: you guess 1 2 and both skip; then players 2 and 3 guess.
    const [three, four, afterShow] = await playGames([
      { args: match("7", 3, "1"), input: "guess 1 2\nskip\nskip\n" },
      { args: match("26", 4, "1"), input: ELIMINATED },
      game,
    ]);
    // A new match: you, at position 1, act before any turn is played.
    expect(three.indexOf("Your turn")).toBeLessThan(
      three.search(/^Player \d/m),
    );
    expect(three).toMatch(
      /^Player 1 guesses 1 2: player 2 skips, player 3 skips$/m,
    );
    expect(three).toMatch(
      /^Player 2 guesses [\d ]+: player 3 skips, player 1 skips$/m,
    );
    expect(three).toMatch(
      /^Player 3 guesses [\d ]+: player 1 skips, player 2 skips$/m,
    );
    expect(three.lastIndexOf("Your turn")).toBeGreaterThan(
      three.indexOf("Player 3 guesses"),
    );
    expect(four).toMatch(
      /^Player 4 guesses [\d ]+: player 1 skips, player 2 /m,
    );
    // After the show the sub turn is over, and player 2 has the main turn.
    const show = `: player 2 skips, player 3 shows ${shown}\n`;
    const next = afterShow.slice(afterShow.indexOf(show) + show.length);
    expect(afterShow).toContain(show);
    expect(next).toMatch(/^Player 2 /m);
    expect(firstMatch(next, /^Player \d/m)).toBe("Player 2");
  });

  test("F4 M10 M11 M19 S6 an eliminated player's turns are skipped", async () => {
    const [skipped, lastLeft] = await playGames([
      { args: match("26", 4, "1"), input: ELIMINATED },
      {
        args: [
          "play-final-answer",
          "--seed",
          "7",
          "--players",
          "3",
          "--position",
          "2",
        ],
        input: "1 2 3\n",
      },
    ]);
    const lost = "Player 1 answers 1 2: Lost";
    const after = skipped.slice(skipped.indexOf(lost) + lost.length);
    // Seed 26: the turns go 2, 3, 4 and around again past position 1; once
    // player 2 is out too, only 3 and 4 play.
    const actors = [...after.matchAll(/^Player (\d) (?:guesses|answers) /gm)];
    expect(actors.map(([, position]) => Number(position))).toEqual([
      2, 3, 4, 2, 3, 4, 2, 3, 4, 3, 4, 3,
    ]);
    expect(after).toMatch(/^Player 2 answers [\d ]+: Lost$/m);
    expect(lastLeft).toMatch(/^Player 1 answers [\d ]+: Eliminated$/m);
    expect(lastLeft).toMatch(/^Player 3 is the last player left/m);
    expect(lastLeft.indexOf("Your final answer")).toBeGreaterThan(
      lastLeft.indexOf("Player 1 answers"),
    );
  });

  test("S7 I3 a refused response is asked again, and a won match asks nobody", async () => {
    const { finalAnswerSet } = await dealOf(match("7", 3, "1"));
    // Seed 12: player 1 guesses 6 2, and player 2 holds 2.
    const [refused, won] = await playGames([
      { args: match("12", 3, "2"), input: "skip\n2\n" },
      {
        args: match("7", 3, "1"),
        input: `answer ${finalAnswerSet.join(" ")}\n`,
      },
    ]);
    expect(refused).toContain("a matching item must be shown. Try again.");
    expect(refused).toMatch(/^Player 1 guesses 6 2: player 2 shows 2$/m);
    expect(won).toContain("Winner: player 1");
    expect(won.indexOf("Your turn", won.indexOf("Winner"))).toBe(-1);
  });

  test("R1 R3 the time runs out for a response and for a main turn", async () => {
    // Seed 1: player 1 guesses 2 4, which player 2 does not hold.
    const stdout = await playOnTheClock(
      [...match("1", 3, "2"), "--turn-time", "1", "--response-time", "1"],
      [
        { after: "You have 1 seconds.", wait: 2000, line: "skip" },
        { after: "You have 1 seconds.", wait: 2000, line: "guess 1 2" },
      ],
    );
    expect(stdout).toContain(
      "Time is up: your move came too late and was not sent.",
    );
    expect(stdout).toMatch(
      /^Player 1 guesses 2 4: player 2 skips, player 3 shows an item$/m,
    );
    expect(stdout).toContain("Player 2 ran out of time and lost the turn.");
    expect(stdout).toMatch(
      /lost the turn\.[\s\S]*^Player 3 (guesses|answers) /m,
    );
  });
});
