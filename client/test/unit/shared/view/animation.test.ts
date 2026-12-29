import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  ANIMATION_SPEEDS,
  DEFAULT_SPEED,
  NO_ANIMATION,
  createAnimation,
  createAnimationSetting,
  describeSpeed,
  speedOf,
  stillAnimation,
} from "../../../../src/shared/view/animation.ts";

import {
  EMOJI_MARKERS,
  PLAIN_MARKERS,
} from "../../../../src/shared/view/markers.ts";
import type { RevealStep } from "../../../../src/shared/view/animation.ts";

class RecordingTerminal {
  printed: string[] = [];
  written = "";
  print(text: string) {
    this.printed.push(text);
  }
  write(text: string) {
    this.written += text;
  }
}

function recordingSleep() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { sleep, delays };
}

function enabled(speed = 1) {
  const { sleep, delays } = recordingSleep();
  return { animation: createAnimation({ speed, sleep }), delays };
}

describe("no animation", () => {
  test("prints a line at once and does not pause", async () => {
    const terminal = new RecordingTerminal();
    await NO_ANIMATION.pause();
    await NO_ANIMATION.typeLine(terminal, "Winner: player 1");
    assert.deepEqual(terminal.printed, ["Winner: player 1"]);
    assert.equal(terminal.written, "");
    assert.equal(NO_ANIMATION.enabled, false);
  });
});

describe("animation", () => {
  test("pauses before a paragraph", async () => {
    const { animation, delays } = enabled();
    await animation.pause();
    assert.deepEqual(delays, [500]);
  });

  test("types a line one character at a time, then ends it", async () => {
    const { animation, delays } = enabled();
    const terminal = new RecordingTerminal();
    await animation.typeLine(terminal, "abc");
    assert.equal(terminal.written, "abc\n");
    assert.deepEqual(delays, [12, 12, 12]);
  });

  test("a long line takes no more than the cap", async () => {
    const { animation, delays } = enabled();
    const line = "x".repeat(100);
    await animation.typeLine(new RecordingTerminal(), line);
    const total = delays.reduce((sum, ms) => sum + ms, 0);
    assert.ok(total <= 400);
  });

  test("an empty line is printed at once", async () => {
    const { animation, delays } = enabled();
    const terminal = new RecordingTerminal();
    await animation.typeLine(terminal, "");
    assert.deepEqual(terminal.printed, [""]);
    assert.deepEqual(delays, []);
  });
});

describe("animation speeds", () => {
  test("go from off to the fastest, Normal by default", () => {
    assert.deepEqual(
      ANIMATION_SPEEDS.map((speed) => describeSpeed(speed)),
      ["off", "slow", "normal", "fast"],
    );
    assert.equal(describeSpeed(DEFAULT_SPEED), "normal");
  });

  test("Normal is twice as slow as Fast, Slow four times", async () => {
    const normal = enabled(2);
    await normal.animation.pause();
    const slow = enabled(4);
    await slow.animation.pause();
    assert.deepEqual([...normal.delays, ...slow.delays], [1000, 2000]);
  });

  test("Off is no animation", () => {
    assert.equal(createAnimation({ speed: 0 }), NO_ANIMATION);
  });

  test("are read from their names, the default for anything else", () => {
    assert.deepEqual(
      ["off", "slow", "normal", "fast"].map((word) => speedOf(word)),
      ANIMATION_SPEEDS,
    );
    assert.equal(speedOf("Slow"), speedOf("slow"));
    assert.equal(speedOf("warp"), DEFAULT_SPEED);
    assert.equal(speedOf(undefined), DEFAULT_SPEED);
  });
});

describe("the animation setting", () => {
  test("gives the animation of its speed, and changes with it", async () => {
    const { sleep, delays } = recordingSleep();
    const setting = createAnimationSetting(1, { sleep });
    assert.equal(setting.speed(), 1);
    await setting.current().pause();
    setting.setSpeed(4);
    await setting.current().pause();
    setting.setSpeed(0);
    assert.equal(setting.current().enabled, false);
    assert.deepEqual(delays, [500, 2000]);
  });
});

describe("reveal", () => {
  const skip: RevealStep = {
    marker: "skip",
    text: "Player 3 skips",
    thinking: null,
  };
  const thought: RevealStep = { ...skip, thinking: "Player 3 is thinking" };

  test("a step nobody thinks about is typed at once, with its marker", async () => {
    const { animation, delays } = enabled();
    const terminal = new RecordingTerminal();
    await animation.reveal(terminal, skip);
    assert.equal(terminal.written, "  · Player 3 skips\n");
    assert.ok(!delays.includes(80));
  });

  test("a thinking player turns a spinner, then the line becomes the answer", async () => {
    const { animation, delays } = enabled();
    const terminal = new RecordingTerminal();
    await animation.reveal(terminal, thought);
    assert.ok(
      terminal.written.startsWith(
        "\r\u001b[K  ⠋ \u{1F914} Player 3 is thinking",
      ),
    );
    assert.match(terminal.written, /⠙ \u{1F914} Player 3 is thinking/u);
    assert.ok(terminal.written.endsWith("\r\u001b[K  · Player 3 skips\n"));
    assert.equal(delays.filter((ms) => ms === 80).length, 12);
  });

  test("the climax keeps the player thinking longer", async () => {
    const { animation, delays } = enabled();
    await animation.reveal(new RecordingTerminal(), {
      ...thought,
      marker: "show",
      climax: true,
    });
    assert.equal(delays.filter((ms) => ms === 80).length, 18);
  });

  test("the spinner turns slower at a slower speed", async () => {
    const { animation, delays } = enabled(2);
    await animation.reveal(new RecordingTerminal(), thought);
    assert.equal(delays.filter((ms) => ms === 160).length, 12);
  });

  test("plain markers replace the emoji", async () => {
    const { sleep } = recordingSleep();
    const plain = createAnimation({ speed: 1, sleep, markers: PLAIN_MARKERS });
    const terminal = new RecordingTerminal();
    await plain.reveal(terminal, { ...thought, marker: "show" });
    assert.match(terminal.written, /⠋ \? Player 3 is thinking/);
    assert.ok(terminal.written.endsWith("  ◆ Player 3 skips\n"));
  });
});

describe("decide", () => {
  test("a spinner while the bot decides, then the head is typed", async () => {
    const { animation, delays } = enabled(2);
    const terminal = new RecordingTerminal();
    await animation.decide(
      terminal,
      "Player 2 is deciding",
      "Player 2 guesses 1 4",
    );
    assert.ok(
      terminal.written.startsWith("\r\u001b[K⠋ \u{1F914} Player 2 is deciding"),
    );
    assert.ok(terminal.written.endsWith("\r\u001b[KPlayer 2 guesses 1 4\n"));
    assert.equal(delays.filter((ms) => ms === 160).length, 12);
  });

  test("without animation, only the head", async () => {
    const terminal = new RecordingTerminal();
    await NO_ANIMATION.decide(
      terminal,
      "Player 2 is deciding",
      "Player 2 guesses 1 4",
    );
    assert.deepEqual(terminal.printed, ["Player 2 guesses 1 4"]);
  });
});

describe("the time allowance", () => {
  test("is none without animation", () => {
    assert.deepEqual(NO_ANIMATION.allowance(4), { turn: 0, response: 0 });
  });

  test("covers the slowest turn of every bot, in whole seconds", () => {
    // A bot turn of 4 players at Fast: pause 0.5, deciding 0.96, head 0.4,
    // and 3 responses of 1.44 + 0.4: 7.38 s; 3 bots: 22.14 s. Before a
    // response: pause, deciding, head and 2 earlier skips of 0.96 + 0.4: 4.58 s.
    assert.deepEqual(enabled(1).animation.allowance(4), {
      turn: 23,
      response: 5,
    });
  });

  test("grows with the speed and the number of players", () => {
    const fast = enabled(1).animation.allowance(4);
    const slow = enabled(4).animation.allowance(4);
    assert.ok(slow.turn >= fast.turn * 4 - 4);
    assert.ok(enabled(1).animation.allowance(6).turn > fast.turn);
  });

  test("a game with one player or none needs none", () => {
    assert.deepEqual(enabled(1).animation.allowance(1), {
      turn: 0,
      response: 0,
    });
  });
});

describe("a still animation: off, on a terminal a user reads", () => {
  const still = stillAnimation(EMOJI_MARKERS);
  const step: RevealStep = {
    marker: "show",
    text: "Player 3 shows 4",
    thinking: "Player 3 is thinking",
    climax: true,
  };

  test("lists the turns with markers, but nothing moves or waits", async () => {
    const terminal = new RecordingTerminal();
    await still.decide(terminal, "Player 2 is deciding", "Player 2 guesses 4");
    await still.reveal(terminal, step);
    assert.deepEqual(terminal.printed, [
      "Player 2 guesses 4",
      "  \u{1F0CF} Player 3 shows 4",
    ]);
    assert.equal(terminal.written, "");
    assert.equal(still.enabled, false);
    assert.equal(still.lists, true);
    assert.deepEqual(still.allowance(4), { turn: 0, response: 0 });
  });

  test("a pipe keeps the one line: no list", () => {
    assert.equal(NO_ANIMATION.lists, false);
    assert.equal(enabled(1).animation.lists, true);
  });
});

describe("the emoji setting", () => {
  // Off (0) gives a still animation: it lists turns, so emoji count there too.
  for (const speed of [1, 0]) {
    test(`is on by default, and off gives the plain markers, at speed ${speed}`, () => {
      const setting = createAnimationSetting(speed, { sleep: async () => {} });
      assert.equal(setting.emoji(), true);
      assert.equal(setting.current().lists, true);
      assert.equal(setting.current().markers.show, "\u{1F0CF}");
      setting.setEmoji(false);
      assert.equal(setting.current().markers.show, "◆");
    });
  }
});
