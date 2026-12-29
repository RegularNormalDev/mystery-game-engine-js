import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GUESS_SCREEN } from "../../../../src/guess/guess-screen.ts";
import { FINAL_ANSWER_SCREEN } from "../../../../src/final-answer/final-answer-screen.ts";
import { GUESSING_RESPONSE_SCREEN } from "../../../../src/guessing-response/guessing-response-screen.ts";
import { runFlowScreen } from "../../../../src/shared/menu/flow-screen.ts";
import { FakeKeyTerminal } from "../../../support/fake-key-terminal.ts";
import { makeContext } from "../../../support/menu-session.ts";
import type { FlowScreen } from "../../../../src/shared/menu/flow-screen.ts";
import type { Key } from "../../../../src/shared/terminal/key-reader.ts";
import type { KeyTerminal } from "../../../../src/shared/terminal/key-terminal.ts";

const screens = [FINAL_ANSWER_SCREEN, GUESSING_RESPONSE_SCREEN, GUESS_SCREEN];

/** Opens Settings, goes to the last field (up past the actions) and presses keys. */
async function playWithDebug(screen: FlowScreen, ...keys: readonly Key[]) {
  const toDebug = Array<Key>(screen.fields.length - 1).fill("down");
  const terminal = new FakeKeyTerminal(
    ["down", "enter", ...toDebug, ...keys, "down", "enter", "escape"],
    [],
  );
  const asked: boolean[] = [];
  const session = {
    makeContext: (seed: number, shown: KeyTerminal, debug: boolean) => {
      asked.push(debug);
      return makeContext(seed, shown);
    },
  };
  await runFlowScreen(terminal, screen, session);
  const repeat =
    terminal.lines.find((line) => line.startsWith("Repeat: ")) ?? "";
  return { asked, repeat, frames: terminal.frames.flat() };
}

describe("the debug setting", () => {
  test("every flow has it last, off by default", () => {
    for (const screen of screens) {
      assert.equal(screen.fields.at(-1)?.name, "debug");
    }
  });

  test("off, the game runs and repeats without debug", async () => {
    for (const screen of screens) {
      const { asked, repeat, frames } = await playWithDebug(screen);
      assert.deepEqual(asked, [false]);
      assert.doesNotMatch(repeat, /--debug/);
      assert.ok(frames.some((line) => /Debug\s+< off >/.test(line)));
    }
  });

  test("Left or Right turns it on, and the repeat command has it", async () => {
    for (const key of ["left", "right"]) {
      const { asked, repeat, frames } = await playWithDebug(GUESS_SCREEN, key);
      assert.deepEqual(asked, [true]);
      assert.match(repeat, /--seed \d+ --debug$/);
      assert.ok(frames.some((line) => /Debug\s+< on >/.test(line)));
    }
  });

  test("a second press turns it off, and digits do nothing", async () => {
    const keys = ["right", "right", "1"];
    const { asked } = await playWithDebug(GUESS_SCREEN, ...keys);
    assert.deepEqual(asked, [false]);
  });
});
