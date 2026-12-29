import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { runMenuSession } from "../../../src/menus/home-menu.ts";
import type { MenuSession } from "../../../src/menus/home-menu.ts";
import { FakeKeyTerminal } from "../../support/fake-key-terminal.ts";
import { createAnimationSetting } from "../../../src/shared/view/animation.ts";
import { makeContext } from "../../support/menu-session.ts";
import type { Key } from "../../../src/shared/terminal/key-reader.ts";
import { itemAt } from "../../support/item-at.ts";

async function walk(
  keys: readonly Key[],
  replies = [],
  animation = createAnimationSetting(0),
) {
  const terminal = new FakeKeyTerminal(keys, replies);
  const session: MenuSession = {
    makeContext,
    runTypedShell: async () => "back",
    animation,
  };
  await runMenuSession(terminal, session);
  return terminal;
}

describe("the intro", () => {
  test("is printed in paragraphs before the home menu", async () => {
    const { lines } = await walk(["escape"]);
    assert.deepEqual(lines.slice(0, 3), [
      "Mystery game client",
      "",
      "Find the hidden Final Answer Set before the bots do.",
    ]);
    const script = lines.findIndex((line) => line.startsWith("To script it"));
    assert.equal(lines[script - 1], "");
    assert.equal(lines[script + 1], "");
    assert.match(itemAt(lines, script + 2), /^\(type help/);
  });

  test("is typed out when animated", async () => {
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    const { lines } = await walk(
      ["escape"],
      [],
      createAnimationSetting(2, { sleep }),
    );
    assert.equal(lines[0], "Mystery game client");
    assert.equal(delays.length > "Mystery game client".length, true);
  });
});

describe("the home menu", () => {
  test("offers Play, How to play, Settings, the command line and Exit", async () => {
    const { frames } = await walk(["escape"]);
    assert.deepEqual(itemAt(frames, 0).slice(2, 7), [
      "> Play",
      "  How to play",
      "  Settings",
      "  Command line (type commands)",
      "  Exit",
    ]);
  });

  test("Settings change the animation, and Back returns home", async () => {
    const animation = createAnimationSetting(2, { sleep: async () => {} });
    const keys = ["down", "down", "enter", "right", "escape", "escape"];
    const { frames } = await walk(keys, [], animation);
    assert.equal(animation.speed(), 1);
    assert.equal(itemAt(frames, -1)[0], "What do you want to do?");
  });

  test("Play opens the complete game with its explanation", async () => {
    const { frames } = await walk(["enter", "escape", "escape"]);
    assert.equal(itemAt(frames, 1)[0], "Play match");
    assert.ok(
      itemAt(frames, 1).some((line) => line.startsWith("The complete game")),
    );
  });

  test("How to play opens the action practices, and Back returns home", async () => {
    const { frames } = await walk(["down", "enter", "escape", "escape"]);
    // Down draws the home menu again, with How to play selected.
    assert.equal(itemAt(frames, 2)[0], "How to play");
    assert.equal(itemAt(frames, 3)[0], "What do you want to do?");
  });
});
