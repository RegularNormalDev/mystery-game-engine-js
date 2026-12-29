import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GUESS_SCREEN } from "../../../src/guess/guess-screen.ts";
import { runFlowScreen } from "../../../src/shared/menu/flow-screen.ts";
import { FakeKeyTerminal } from "../../support/fake-key-terminal.ts";
import { makeContext } from "../../support/menu-session.ts";

describe("GUESS_SCREEN", () => {
  test("offers the settings of a guess", () => {
    assert.deepEqual(
      GUESS_SCREEN.fields.map(({ name }) => name),
      ["global", "players", "final-answer-set", "player-set", "seed", "debug"],
    );
  });

  test("plays a game from the menu", async () => {
    const terminal = new FakeKeyTerminal(["enter", "escape"], ["1 2 3"]);
    await runFlowScreen(terminal, GUESS_SCREEN, { makeContext });
    assert.ok(terminal.lines.some((line) => line.startsWith("Shown: ")));
    assert.ok(
      terminal.lines.some((line) =>
        line.startsWith("Repeat: mystery play-guess --global 10"),
      ),
    );
  });
});
