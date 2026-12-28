import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { runDisplaySettings } from "../../../src/menus/display-settings.js";
import { createAnimationSetting } from "../../../src/shared/view/animation.js";
import { BACK, EXIT } from "../../../src/shared/menu/menu-widget.js";
import { FakeKeyTerminal } from "../../support/fake-key-terminal.js";

async function open(keys, speed = 2) {
  const setting = createAnimationSetting(speed, { sleep: async () => {} });
  const terminal = new FakeKeyTerminal(keys);
  const outcome = await runDisplaySettings(terminal, setting);
  return { setting, terminal, outcome };
}

describe("the home Settings", () => {
  test("show the speed of the animation now, with its hint", async () => {
    const { terminal } = await open(["escape"]);
    const [frame] = terminal.frames;
    assert.equal(frame[0], "Settings");
    assert.ok(frame.includes("> Animation  < normal >"));
    assert.ok(frame.includes("  Emoji      on"));
    assert.ok(
      frame.includes(
        "How fast games unroll: the pause before each turn and the typing of its lines.",
      ),
    );
  });

  test("Back keeps the speed chosen, for the whole program", async () => {
    const { setting, outcome } = await open(["right", "escape"]);
    assert.equal(setting.speed(), 1);
    assert.equal(outcome, BACK);
  });

  test("the action row also goes back", async () => {
    const { setting, outcome } = await open(["left", "down", "down", "enter"]);
    assert.equal(setting.speed(), 4);
    assert.equal(outcome, BACK);
  });

  test("Ctrl+C leaves the program", async () => {
    const { outcome } = await open(["interrupt"]);
    assert.equal(outcome, EXIT);
  });

  test("Emoji switch the markers of the game output", async () => {
    const { setting, terminal } = await open(["down", "right", "escape"]);
    assert.equal(setting.emoji(), false);
    assert.ok(
      terminal.frames[1].includes(
        "Emoji in the game output; off uses plain markers.",
      ),
    );
  });
});
