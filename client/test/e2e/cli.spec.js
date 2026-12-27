// The CLI as a process, from average cases to edge cases. Seeds make every
// run repeatable.
import { expect, test } from "@playwright/test";

import { countLines, runCli } from "./run-cli.js";

const scenario = (...args) => runCli(["scenario", "--seed", "7", ...args]);

test.describe("scenario: game results", () => {
  test("a correct answer wins, with exactly one winner", async () => {
    const { stdout, code } = await scenario("--answer", "correct");
    expect(code).toBe(0);
    expect(stdout).toContain("Client (player 1): Winner");
    expect(countLines(stdout, /^Winner: player \d+$/)).toBe(1);
  });

  test("an incorrect answer is eliminated and a bot wins", async () => {
    const { stdout } = await scenario("--answer", "incorrect");
    expect(stdout).toContain("Client (player 1): Eliminated");
    expect(stdout).toMatch(/^Winner: player [2-4]$/m);
  });

  test("the largest allowed Final Answer Set still runs", async () => {
    // Every player holds an item (D106): 4 + 2 * 1 items fit in 6.
    const { stdout } = await scenario(
      "--global",
      "6",
      "--final-answer-set",
      "4",
      "--players",
      "2",
    );
    expect(stdout).toContain("Status: Completed");
  });
});

test.describe("scenario: invalid input", () => {
  const invalidSettings = [
    [["--global", "0"], "global item set must have at least 3 items"],
    [
      ["--global", "2", "--final-answer-set", "1"],
      "global item set must have at least 3 items",
    ],
    [
      ["--global", "5", "--final-answer-set", "0"],
      "final answer set must not be empty",
    ],
    [
      ["--global", "5", "--final-answer-set", "5"],
      "not enough items for every set",
    ],
    [
      ["--global", "5", "--final-answer-set", "6"],
      "not enough items for every set",
    ],
    [["--players", "1"], "at least 2 players are needed"],
    // The client is one player, so 0 players means -1 bots.
    [["--players", "0"], "the number of bots must be 0 or more"],
  ];
  for (const [args, reason] of invalidSettings) {
    test(`settings ${args.join(" ")} are invalid: ${reason}`, async () => {
      const { stdout } = await scenario(...args);
      expect(stdout).toContain("Status: Invalid");
      expect(stdout).toContain(`Reason: ${reason}`);
    });
  }

  const invalidAnswers = [
    ["empty", "empty answer"],
    ["duplicate", "duplicate item"],
    ["short", "size differs from the Final Answer Set"],
  ];
  for (const [answer, reason] of invalidAnswers) {
    test(`a ${answer} answer is invalid: ${reason}`, async () => {
      const { stdout } = await scenario("--answer", answer);
      expect(stdout).toContain(`Reason: ${reason}`);
    });
  }
});

test.describe("scale", () => {
  test("prints every combination and keeps invalid rows", async () => {
    const { stdout } = await runCli([
      "scale",
      "--global",
      "3,5",
      "--final-answer-set",
      "1,4",
      "--players",
      "1,3",
      "--seed",
      "7",
    ]);
    expect(countLines(stdout, /^\d/)).toBe(8);
    expect(countLines(stdout, /Invalid/)).toBe(7);
  });

  test("the same seed gives the same report", async () => {
    const args = [
      "scale",
      "--global",
      "5,10",
      "--final-answer-set",
      "2",
      "--players",
      "3",
      "--answer",
      "incorrect",
      "--seed",
      "11",
    ];
    const [first, second] = await Promise.all([runCli(args), runCli(args)]);
    expect(first.stdout).toBe(second.stdout);
  });
});

test.describe("the complete game", () => {
  test("--position chooses the client's seat", async () => {
    const { stdout } = await runCli([
      "play-match",
      "--position",
      "2",
      "--seed",
      "7",
    ]);
    expect(stdout).toContain("You are player 2 of 4.");
  });

  test("settings prints every block and whether the engine accepts them", async () => {
    const { stdout, code } = await runCli(["settings", "--turn-time", "fast"]);
    expect(stdout).toContain("Your position: random");
    expect(stdout).toContain(
      "Time limits: main turn fast · 30 seconds, response fast · 30 seconds",
    );
    expect(stdout).toContain("Settings: valid");
    expect(code).toBe(0);
  });

  test("settings the engine refuses give its reason, and exit code 1", async () => {
    const { stdout, code } = await runCli([
      "settings",
      "--players",
      "3",
      "--position",
      "4",
    ]);
    expect(stdout).toContain(
      "Cannot play: a position goes from 1 to the number of players",
    );
    expect(code).toBe(1);
  });
});

test.describe("usage errors", () => {
  test("an unknown answer exits with code 2", async () => {
    const { stderr, code } = await scenario("--answer", "lucky");
    expect(code).toBe(2);
    expect(stderr).toContain('unknown answer "lucky"');
  });
});

test.describe("menu", () => {
  const DOWN = "\u001b[B";
  const CTRL_C = "\u0003";

  test("shows the intro and the home menu, and Ctrl+C leaves with code 0", async () => {
    const { stdout, code } = await runCli(["menu"], CTRL_C);
    expect(code).toBe(0);
    expect(stdout).toContain("Mystery game client");
    expect(stdout).toMatch(/^> Play$/m);
    expect(stdout).toContain("  How to play");
  });

  test("How to play, Final Answer, Play plays a final answer match with a repeat command", async () => {
    // How to play > Final Answer > Settings > Position (three rows down) 1 >
    // Esc > Play: on a drawn seat the bots may finish before you answer.
    const keys = `${DOWN}\r\r${DOWN}\r${DOWN}${DOWN}${DOWN}1\u001b\r4 5 6\r\u001b\u001b\u001b`;
    const { stdout } = await runCli(["menu"], keys);
    expect(stdout).toContain("Your final answer");
    expect(countLines(stdout, /^Winner: player \d+$/)).toBe(1);
    expect(stdout).toMatch(/Repeat: mystery play-final-answer --global 10/);
  });

  test("an invalid size reaches the engine and shows its reason", async () => {
    // How to play > Final Answer > Settings > Players (two rows down) typed 1 > Esc > Play
    const keys = `${DOWN}\r\r${DOWN}\r${DOWN}${DOWN}1\u001b\r\u001b\u001b\u001b`;
    const { stdout } = await runCli(["menu"], keys);
    expect(stdout).toContain("Cannot play: at least 2 players are needed");
  });

  test("a menu round repeats with the printed command", async () => {
    const first = await runCli(
      ["menu"],
      `${DOWN}\r${DOWN}${DOWN}\r${DOWN}\r${DOWN}${DOWN}${DOWN}${DOWN}7${DOWN}\r1\r\u001b\u001b\u001b\u001b`,
    );
    const repeat = first.stdout.match(/^Repeat: mystery (.+)$/m)[1];
    expect(repeat).toContain("--seed 7");
    const again = await runCli(repeat.split(" "), "1\n");
    expect(again.stdout).toContain("Your Player Set:");
  });

  test("the command line goes back to the menu with back, and exit leaves", async () => {
    const back = await runCli(
      ["menu"],
      `${DOWN}${DOWN}${DOWN}\rhelp\rback\r${CTRL_C}`,
    );
    expect(back.code).toBe(0);
    expect(back.stdout).toContain("Commands:");
    expect(back.stdout.lastIndexOf("What do you want to do?")).toBeGreaterThan(
      back.stdout.indexOf("Commands:"),
    );
    const exit = await runCli(["menu"], `${DOWN}${DOWN}${DOWN}\rexit\r`);
    const banner = exit.stdout.indexOf("Command line. Type help");
    expect(banner).toBeGreaterThan(0);
    expect(exit.stdout.indexOf("What do you want to do?", banner)).toBe(-1);
  });

  test("with no arguments on a pipe it stays the typed shell", async () => {
    const { stdout } = await runCli([], "help\nexit\n");
    expect(stdout).toContain("mystery> ");
    expect(stdout).not.toContain("What do you want to do?");
  });
});

test("play-guess asks again for a refused guess", async () => {
  const args = ["play-guess", "--seed", "4"];
  const { stdout, code } = await runCli(args, "1 1 2\n1 2 3\n");
  expect(stdout).toContain("Invalid guess: duplicate item. Try again.");
  expect(stdout).toContain("Shown: ");
  expect(code).toBe(0);
});

test("play-match is played to a winner through the engine", async () => {
  const args = ["play-match", "--seed", "4", "--players", "2"];
  const { stdout, code } = await runCli(args, "answer 1 2\nanswer 1 2 3\n");
  expect(stdout).toContain("Invalid move: size differs from the Final Answer");
  expect(stdout).toMatch(/Winner: player \d/);
  expect(code).toBe(0);
});

test("play-match reminds the sets once per turn, not after a refused move", async () => {
  const args = [
    "play-match",
    "--seed",
    "4",
    "--players",
    "2",
    "--position",
    "1",
  ];
  const { stdout } = await runCli(args, "answer 1 2\nanswer 1 2 3\n");
  const reminder =
    "\n\nGlobal Item Set: 1 2 3 4 5 6 7 8 9 10\nYour Player Set: ";
  expect(stdout.split(reminder)).toHaveLength(2);
  expect(stdout).toContain("Shown to you: nothing yet");
  expect(stdout).toMatch(
    /^A mystery hides in the Global Item Set of 10 items: 3 of them/,
  );
  // 10 items, a Final Answer Set of 3, 2 players holding 1 each: 5 left over.
  expect(stdout).toContain(
    "The 5 left over form the Remaining Item Set: nobody holds them",
  );
  // On a pipe the prompt and its reply share no line: the prompt ends it.
  expect(stdout).toContain(
    "Invalid move: size differs from the Final Answer Set. Try again.\nYour turn",
  );
  expect(stdout).toContain("Lost\n\nPlayer 2 is the last player left");
});

test("help prints the commands and exits successfully", async () => {
  const { stdout, stderr, code } = await runCli(["help"]);
  expect(code).toBe(0);
  expect(stdout).toContain("play-match");
  expect(stderr).toBe("");
});

test("Ctrl+C during a round opened from the menu leaves the program", async () => {
  const toPlayMatch = "\u001b[B\u001b[B\u001b[B\r\r";
  const { stdout, code } = await runCli(
    ["menu"],
    `${toPlayMatch}\u0003\rhelp\r`,
  );
  expect(code).toBe(0);
  const afterInterrupt = stdout.slice(stdout.indexOf("Repeat:"));
  expect(afterInterrupt).not.toContain("Up/Down");
});
