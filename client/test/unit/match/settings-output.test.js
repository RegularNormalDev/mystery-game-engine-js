import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { runCommand } from "../../../src/program/commands.js";
import { defaultOptions } from "../../../src/shared/command-line/arguments.js";
import { FakeTerminal } from "../../support/fake-terminal.js";
import { AlwaysLowest } from "mystery-game-engine";

async function settings(options = {}) {
  const terminal = new FakeTerminal();
  const exitCode = await runCommand(
    { command: "settings", options: { ...defaultOptions(false), ...options } },
    { terminal, seed: AlwaysLowest, debugLog: () => {} },
  );
  return { lines: terminal.lines, exitCode };
}

describe("settings", () => {
  test("prints every block of the complete game, and that it is valid", async () => {
    const { lines, exitCode } = await settings();
    assert.deepEqual(lines, [
      "Players: 4, you and 3 bots",
      "Your position: random",
      "Global Item Set: 10 items",
      "Final Answer Set: 3 items",
      "Player Set: 1 items each",
      "Main actions: guess, final answer",
      "Time limits: none",
      "Main turns: no limit",
      "Sets shown at the end: no",
      "Settings: valid",
    ]);
    assert.equal(exitCode, undefined);
  });

  test("a chosen position and time limits are printed as chosen", async () => {
    const { lines } = await settings({
      position: 2,
      "turn-time": 30,
      "response-time": 10,
    });
    assert.ok(lines.includes("Your position: 2"));
    assert.ok(
      lines.includes(
        "Time limits: main turn fast · 30 seconds, response 10 seconds",
      ),
    );
  });

  test("settings the engine refuses give its reason, and exit code 1", async () => {
    const { lines, exitCode } = await settings({ players: 3, position: 4 });
    assert.equal(
      lines.at(-1),
      "Cannot play: a position goes from 1 to the number of players",
    );
    assert.equal(exitCode, 1);
  });
});
