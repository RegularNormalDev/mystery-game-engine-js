import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Hidden } from "mystery-game-engine";

import {
  NO_ANIMATION,
  createAnimation,
  stillAnimation,
} from "../../../../src/shared/view/animation.ts";
import { PLAIN_MARKERS } from "../../../../src/shared/view/markers.ts";
import {
  guessSteps,
  printOpenTurn,
  printReport,
  skipSteps,
  verdictStep,
} from "../../../../src/shared/game/turn-report.ts";
import { FakeTerminal } from "../../../support/fake-terminal.ts";

const report = {
  line: "Player 2 guesses 6 1 2: player 3 skips, player 1 shows an item",
  head: "Player 2 guesses 6 1 2",
  steps: guessSteps({ skippedBy: [3], shownBy: 1, shownItem: Hidden }, 4),
};

describe("guessSteps", () => {
  test("the others think, the one who shows is the climax", () => {
    assert.deepEqual(report.steps, [
      {
        marker: "skip",
        text: "Player 3 skips",
        thinking: "Player 3 is thinking",
      },
      {
        marker: "show",
        text: "Player 1 shows an item",
        thinking: "Player 1 is thinking",
        climax: true,
      },
    ]);
  });

  test("the client's own responses come at once", () => {
    const steps = guessSteps({ skippedBy: [2], shownBy: 4, shownItem: 7 }, 4);
    assert.deepEqual(
      steps.map(({ text, thinking }) => [text, thinking]),
      [
        ["Player 2 skips", "Player 2 is thinking"],
        ["You show 7", null],
      ],
    );
    const skipped = guessSteps(
      { skippedBy: [4], shownBy: null, shownItem: null },
      4,
    );
    assert.equal(skipped[0]?.text, "You skip");
  });

  test("when nobody showed, the list says so", () => {
    const steps = guessSteps(
      { skippedBy: [3], shownBy: null, shownItem: null },
      1,
    );
    assert.deepEqual(steps.at(-1), {
      marker: "nobody",
      text: "Nobody showed an item",
      thinking: null,
    });
  });
});

describe("verdictStep", () => {
  test("is checked longest, with the marker of the outcome", () => {
    assert.deepEqual(verdictStep(false, "Lost"), {
      marker: "lost",
      text: "Lost",
      thinking: "Checking the Final Answer",
      climax: true,
    });
    assert.equal(verdictStep(true, "Won").marker, "won");
  });
});

describe("printReport", () => {
  test("without animation, the turn stays one line", async () => {
    const terminal = new FakeTerminal();
    await printReport(report, { terminal, animation: NO_ANIMATION });
    assert.deepEqual(terminal.lines, ["", report.line]);
  });

  test("still, on a terminal a user reads, the list comes at once", async () => {
    const terminal = new FakeTerminal();
    const animation = stillAnimation(PLAIN_MARKERS);
    await printReport(report, { terminal, animation });
    assert.deepEqual(terminal.lines, [
      "",
      "Player 2 guesses 6 1 2",
      "",
      "  · Player 3 skips",
      "  ◆ Player 1 shows an item",
    ]);
  });

  test("with animation, the head, a blank line, then the steps", async () => {
    const terminal = new FakeTerminal();
    const animation = createAnimation({ speed: 1, sleep: async () => {} });
    await printReport(report, { terminal, animation });
    const shown = terminal.lines.map((line) => line.split("\r\u001b[K").at(-1));
    assert.deepEqual(shown, [
      "",
      "Player 2 guesses 6 1 2",
      "",
      "  · Player 3 skips",
      "  \u{1F0CF} Player 1 shows an item",
    ]);
  });
});

describe("skipSteps", () => {
  test("each earlier player skips after thinking", () => {
    assert.deepEqual(skipSteps([2]), [
      {
        marker: "skip",
        text: "Player 2 skips",
        thinking: "Player 2 is thinking",
      },
    ]);
  });
});

describe("a turn still open", () => {
  const animated = () => ({
    terminal: new FakeTerminal(),
    animation: createAnimation({ speed: 1, sleep: async () => {} }),
  });
  const shown = (terminal: FakeTerminal) =>
    terminal.lines.map((line) => line.split("\r\u001b[K").at(-1));
  const open = {
    line: "Player 2 guesses 6 1 2",
    head: "Player 2 guesses 6 1 2",
    steps: skipSteps([3]),
  };

  test("prints its head and the skips so far, then a blank line", async () => {
    const context = animated();
    const onScreen = await printOpenTurn(open, context, {
      head: false,
      steps: 0,
    });
    assert.deepEqual(onScreen, { head: true, steps: 1 });
    assert.deepEqual(shown(context.terminal), [
      "Player 2 guesses 6 1 2",
      "",
      "  · Player 3 skips",
      "",
    ]);
  });

  test("prints nothing again when nothing is new", async () => {
    const context = animated();
    const onScreen = { head: true, steps: 1 };
    assert.equal(await printOpenTurn(open, context, onScreen), onScreen);
    assert.deepEqual(context.terminal.lines, []);
  });

  test("once ended, only the rest is printed, with no head", async () => {
    const context = animated();
    await printReport(report, context, { head: true, steps: 1 });
    assert.deepEqual(shown(context.terminal), [
      "",
      "  \u{1F0CF} Player 1 shows an item",
    ]);
  });
});
