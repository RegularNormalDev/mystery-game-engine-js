// The same CLI through the browser terminal, the page Playwright MCP drives:
// the arrow-key menu at /, and the typed shell at /?mode=shell.
import { expect, test } from "@playwright/test";

import { openTerminal, typeLine } from "./terminal-page.ts";
import type { Page } from "@playwright/test";

/** @param keys Key names, pressed one after the other. */
async function pressKeys(
  page: Page,
  ...keys: readonly string[]
): Promise<void> {
  for (const key of keys) {
    await page.keyboard.press(key);
  }
}

/** Types a play-match command, then presses Enter after its welcome. */
async function startMatch(page: Page, command: string): Promise<void> {
  await typeLine(page, command);
  await expectTranscript(page, "Press Enter to start.");
  await page.keyboard.press("Enter");
}

function expectTranscript(
  page: Page,
  text: string | RegExp,
  options?: { readonly timeout?: number },
): Promise<void> {
  return expect(page.locator("#transcript")).toContainText(text, options);
}

/** Everything the terminal shows. */
async function shownText(page: Page): Promise<string> {
  return (await page.locator("#transcript").textContent()) ?? "";
}

test.describe("typed shell", () => {
  test.beforeEach(async ({ page }) => openTerminal(page));

  test("help lists the commands", async ({ page }) => {
    await typeLine(page, "help");
    await expectTranscript(page, "scenario  Run one scenario");
  });

  test("invalid settings show the engine's reason", async ({ page }) => {
    await typeLine(page, "scenario --global 5 --final-answer-set 5");
    await expectTranscript(page, "Reason: not enough items for every set");
  });

  test("a guessing response round ends with what was shown", async ({
    page,
  }) => {
    await typeLine(page, "play-guessing-response --seed 14");
    await expectTranscript(page, "Your response");
    await typeLine(page, "2");
    await expectTranscript(page, "Shown: 2 by player 2");
  });

  test("a guess ends with what was shown", async ({ page }) => {
    await typeLine(page, "play-guess --seed 4");
    await expectTranscript(page, "Your guess");
    await typeLine(page, "1 2 3");
    await expectTranscript(page, /Shown: /);
  });

  test("a match is played turn by turn", async ({ page }) => {
    await startMatch(page, "play-match --seed 4 --players 2");
    await expectTranscript(page, "Your turn");
    await typeLine(page, "answer 1 2 3");
    await expectTranscript(page, /Winner: player \d/);
  });

  test("a move typed after the time limit is not sent", async ({ page }) => {
    await startMatch(page, "play-match --seed 7 --position 1 --turn-time 1");
    await expectTranscript(page, "You have 1 seconds.");
    // The time limit is 1 second, counted by the CLI: type only after it.
    const askedAt = Date.now();
    await expect
      .poll(() => Date.now() - askedAt, { intervals: [250] })
      .toBeGreaterThan(1500);
    await typeLine(page, "answer 1 2 3");
    await expectTranscript(
      page,
      "Time is up: your move came too late and was not sent.",
    );
    await expectTranscript(page, "Player 1 ran out of time and lost the turn.");
  });

  test("a played match ends with one winner", async ({ page }) => {
    await typeLine(page, "play-final-answer --seed 7");
    await expectTranscript(page, "Your final answer");
    await typeLine(page, "4 5 6");
    await expectTranscript(page, /Winner: player \d/);
    await expect(page.locator(".xterm-rows")).toContainText("Winner: player");
  });
});

// The only browser tests with animation on: the rest run without it, fast.
// The only browser tests with animation or emoji on: the rest run without,
// fast, and read the one-line turns.
test.describe("animation", () => {
  test("the time counts down on the prompt, and at 0 the match goes on", async ({
    page,
  }) => {
    await openTerminal(page, { animation: "fast" });
    const match = "play-match --seed 7 --players 2 --position 1 --turn-time 2";
    await startMatch(page, match);
    // 2 s, and 4 s the animation may take at Fast with 2 players.
    await expectTranscript(page, /\[[56]s\] Your turn/);
    await expectTranscript(page, /\[[12]s\] Your turn/, { timeout: 10_000 });
    await expectTranscript(page, "Time is up.");
    await expectTranscript(page, "Player 1 ran out of time and lost the turn.");
  });

  // Player 2 holds 3, so it shows it; then its Final Answer is wrong.
  const MATCH = "play-match --seed 4 --players 2 --position 1";

  test("each response is revealed after a spinner, with emoji", async ({
    page,
  }) => {
    await openTerminal(page, { animation: "fast", emoji: true });
    await startMatch(page, MATCH);
    await expectTranscript(page, "Your turn");
    await typeLine(page, "guess 1 2 3");
    await expectTranscript(page, "Player 2 is thinking");
    await expectTranscript(page, "\u{1F0CF} Player 2 shows 3");
    await expectTranscript(page, "\u{1F4A5} Lost");
    await expectTranscript(page, "Winner: player 1");
    await expect(page.locator("#transcript")).not.toContainText("is thinking");
  });

  test("the responses before yours come before your prompt", async ({
    page,
  }) => {
    await openTerminal(page, { animation: "fast", emoji: false });
    // Player 1 guesses 2 4 6 and player 2 skips; then you, at 3, respond.
    await startMatch(page, "play-match --seed 1 --players 3 --position 3");
    await expectTranscript(page, "Your response");
    const transcript = await shownText(page);
    const prompt = transcript.lastIndexOf("Your response");
    const before = transcript.slice(0, prompt);
    expect(before).toContain("Player 1 guesses 2 4 6\n\n");
    expect(before).toContain("· Player 2 skips");
    await typeLine(page, "skip");
    await expectTranscript(page, "· You skip");
  });

  test("with animation off, the list comes at once, emoji and all", async ({
    page,
  }) => {
    await openTerminal(page, { animation: "off", emoji: true });
    await startMatch(page, MATCH);
    await expectTranscript(page, "Your turn");
    await typeLine(page, "guess 1 2 3");
    await expectTranscript(page, "Player 1 guesses 1 2 3");
    await expectTranscript(page, "\u{1F0CF} Player 2 shows 3");
    await expectTranscript(page, "\u{1F4A5} Lost");
    const shown = await shownText(page);
    expect(shown).not.toContain("is thinking");
    expect(shown).not.toContain("is deciding");
  });

  test("with emoji off, the reveal uses plain markers", async ({ page }) => {
    await openTerminal(page, { animation: "fast", emoji: false });
    await startMatch(page, MATCH);
    await expectTranscript(page, "Your turn");
    await typeLine(page, "guess 1 2 3");
    await expectTranscript(page, "◆ Player 2 shows 3");
    await expectTranscript(page, "x Lost");
  });
});

test.describe("menu", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expectTranscript(page, "What do you want to do?");
    await page.locator("#terminal").click();
  });

  test("shows what the client is and the home menu", async ({ page }) => {
    const transcript = page.locator("#transcript");
    await expect(transcript).toContainText("Mystery game client");
    await expect(transcript).toContainText("> Play");
    await expect(transcript).toContainText("  How to play");
    await expect(transcript).toContainText("  Command line (type commands)");
  });

  test("Play opens the complete game with its explanation", async ({
    page,
  }) => {
    await pressKeys(page, "Enter");
    await expectTranscript(page, "Play match");
    await expectTranscript(page, "The complete game");
  });

  test("Settings explain the highlighted setting", async ({ page }) => {
    // Play > Settings: Global Item Set first, then Position four rows down.
    await pressKeys(page, "Enter", "ArrowDown", "Enter");
    await expectTranscript(
      page,
      "How many items the game has, numbered from 1.",
    );
    await pressKeys(page, "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown");
    await expectTranscript(
      page,
      "Your seat in the turn order; random lets the engine draw it.",
    );
  });

  test("the time presets stay linked: the turn is never below the response", async ({
    page,
  }) => {
    // Play > Settings, down to Response time: Fast. The turn stays Off.
    await pressKeys(page, "Enter", "ArrowDown", "Enter");
    await pressKeys(page, ...Array(6).fill("ArrowDown"));
    await pressKeys(page, "ArrowRight", "ArrowRight", "ArrowRight");
    await expectTranscript(page, /> Response time +< fast · 30 seconds >/);
    await expectTranscript(page, /Turn time +off · no limit/);
    // Turn time from Off down to Turbo pulls the response down with it.
    await pressKeys(page, "ArrowUp", ...Array(4).fill("ArrowRight"));
    await expectTranscript(page, /> Turn time +< turbo · 15 seconds >/);
    await expectTranscript(page, /Response time +turbo · 15 seconds/);
  });

  test("How to play explains the game, and each action as it is chosen", async ({
    page,
  }) => {
    await pressKeys(page, "ArrowDown", "Enter");
    await expectTranscript(page, "Practice one action at a time here");
    await expectTranscript(
      page,
      "Name the hidden Final Answer Set: right wins, wrong eliminates you.",
    );
    await pressKeys(page, "ArrowDown");
    await expectTranscript(
      page,
      "Ask about some items: the other players show one they hold, or skip.",
    );
    await pressKeys(page, "Enter");
    await expectTranscript(page, "Make one guess");
    await expectTranscript(page, "Back to How to play");
  });

  test("How to play, Final Answer, Play plays a final answer match", async ({
    page,
  }) => {
    await pressKeys(page, "ArrowDown", "Enter", "Enter");
    await expectTranscript(page, "Play final answer");
    // Settings > Position 1: on a drawn seat the bots may finish first.
    await pressKeys(page, "ArrowDown", "Enter", "ArrowDown", "ArrowDown");
    await pressKeys(page, "ArrowDown");
    await page.keyboard.type("1");
    await pressKeys(page, "Escape", "Enter");
    await expectTranscript(page, "Your final answer");
    await typeLine(page, "4 5 6");
    await expectTranscript(page, /Winner: player \d/);
    await expectTranscript(page, "Repeat: mystery play-final-answer");
  });

  test("the arrows change a setting of the guessing response flow", async ({
    page,
  }) => {
    const transcript = page.locator("#transcript");
    await pressKeys(page, "ArrowDown", "Enter", "ArrowDown", "ArrowDown");
    await pressKeys(page, "Enter", "ArrowDown", "Enter");
    await expect(transcript).toContainText("Play guessing response: settings");
    await pressKeys(page, "ArrowDown", "ArrowDown", "ArrowDown", "ArrowRight");
    await expect(transcript).toContainText("> Player Set  < 2 >");
    await pressKeys(page, "Escape");
    await expect(transcript).toContainText("Player Set 2");
  });

  test("an invalid size shows the engine's reason", async ({ page }) => {
    const transcript = page.locator("#transcript");
    await pressKeys(page, "ArrowDown", "Enter", "Enter", "ArrowDown", "Enter");
    await pressKeys(page, "ArrowDown", "ArrowDown");
    await page.keyboard.type("1");
    await pressKeys(page, "Escape", "Enter");
    await expect(transcript).toContainText(
      "Cannot play: at least 2 players are needed",
    );
  });

  test("the Guess practice plays a guess", async ({ page }) => {
    await pressKeys(page, "ArrowDown", "Enter", "ArrowDown", "Enter", "Enter");
    await expectTranscript(page, "Your guess");
    await typeLine(page, "1 2 3");
    await expectTranscript(page, "Repeat: mystery play-guess --global 10");
  });

  test("Debug is off until turned on in Settings", async ({ page }) => {
    const transcript = page.locator("#transcript");
    await pressKeys(page, "ArrowDown", "Enter", "ArrowDown", "Enter");
    await expect(transcript).toContainText("Debug off");
    await pressKeys(
      page,
      "ArrowDown",
      "Enter",
      "ArrowUp",
      "ArrowUp",
      "ArrowUp",
    );
    await pressKeys(page, "ArrowRight", "ArrowDown", "Enter");
    await expect(transcript).toContainText('"event":"play.start"');
  });

  test("Settings choose the animation speed and emoji for the whole run", async ({
    page,
  }) => {
    await pressKeys(page, "ArrowDown", "ArrowDown", "Enter");
    // The tests run with MYSTERY_ANIMATION=off.
    await expectTranscript(page, /> Animation +< off >/);
    await expectTranscript(
      page,
      "How fast games unroll: the pause before each turn and the typing of its lines.",
    );
    await pressKeys(page, "ArrowRight");
    await expectTranscript(page, /> Animation +< slow >/);
    // The tests run with MYSTERY_EMOJI=off too.
    await pressKeys(page, "ArrowDown");
    await expectTranscript(page, /> Emoji +< off >/);
    await pressKeys(page, "ArrowRight");
    await expectTranscript(page, /> Emoji +< on >/);
    await pressKeys(page, "Escape");
    await expectTranscript(page, "What do you want to do?");
  });

  test("a refused game stands apart, with its Repeat line", async ({
    page,
  }) => {
    // Play > Settings > Players 1 > Play with these settings.
    await pressKeys(page, "Enter", "ArrowDown", "Enter", "ArrowDown", "1");
    await pressKeys(page, "Escape", "Enter");
    const transcript = page.locator("#transcript");
    await expect(transcript).toContainText("Repeat: mystery play-match");
    const lines = (await shownText(page)).split("\n");
    const at = lines.findIndex((line) =>
      line.startsWith("Cannot play: at least 2 players are needed"),
    );
    expect(lines[at - 1]?.trim()).toBe("");
    expect(lines[at + 1]?.trim()).toBe("");
    expect(lines[at + 2]).toMatch(/^Repeat: mystery play-match/);
    // The Repeat line may wrap; the wait comes after a blank line.
    const wait = lines.indexOf("Press Enter to return to the menu.");
    expect(wait).toBeGreaterThan(at + 2);
    expect(lines[wait - 1]?.trim()).toBe("");
  });

  test("after a game the menu waits for Enter", async ({ page }) => {
    // Play > Settings > Players 1 > Play with these settings: refused at once.
    await pressKeys(page, "Enter", "ArrowDown", "Enter", "ArrowDown", "1");
    await pressKeys(page, "Escape", "Enter");
    const wait = "Press Enter to return to the menu.";
    await expectTranscript(page, wait);
    // Is a menu drawn after the wait line?
    const menuBack = async () => {
      const shown = await shownText(page);
      return shown.lastIndexOf("Back to main menu") > shown.lastIndexOf(wait);
    };
    await pressKeys(page, "ArrowDown");
    expect(await menuBack()).toBe(false);
    await pressKeys(page, "Enter");
    await expect.poll(menuBack).toBe(true);
  });

  test("Command line opens the typed shell", async ({ page }) => {
    await pressKeys(page, "ArrowDown", "ArrowDown", "ArrowDown", "Enter");
    await expectTranscript(page, "mystery> ");
    await typeLine(page, "help");
    await expectTranscript(page, "Commands:");
  });
});
