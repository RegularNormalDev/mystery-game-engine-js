import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { runHowToPlay } from "../../../src/menus/how-to-play-menu.ts";
import { BACK, EXIT } from "../../../src/shared/menu/menu-widget.ts";
import { FakeKeyTerminal } from "../../support/fake-key-terminal.ts";
import { makeContext } from "../../support/menu-session.ts";
import { itemAt } from "../../support/item-at.ts";

const session = { makeContext };

describe("How to play", () => {
  test("shows the overview, the three actions and the hint of the first", async () => {
    const terminal = new FakeKeyTerminal(["escape"]);
    assert.equal(await runHowToPlay(terminal, session), BACK);
    const first = itemAt(terminal.frames, 0);
    assert.equal(first[0], "How to play");
    assert.ok(first.some((line) => line.includes("Final Answer Set")));
    assert.ok(first.includes("> Final Answer"));
    assert.ok(first.includes("  Guess"));
    assert.ok(first.includes("  Guessing Response"));
    assert.ok(first.includes("  Back to main menu"));
    assert.ok(
      first.includes(
        "Name the hidden Final Answer Set: right wins, wrong eliminates you.",
      ),
    );
  });

  test("the hint changes as Down moves to another action", async () => {
    const terminal = new FakeKeyTerminal(["down", "escape"]);
    await runHowToPlay(terminal, session);
    assert.ok(
      itemAt(terminal.frames, 1).includes(
        "Ask about some items: the other players show one they hold, or skip.",
      ),
    );
  });

  test("Enter opens the action with its explanation, and Back returns here", async () => {
    const terminal = new FakeKeyTerminal(["down", "enter", "escape", "escape"]);
    assert.equal(await runHowToPlay(terminal, session), BACK);
    const guess = itemAt(
      terminal.frames.filter((frame) => frame[0] === "Play guess"),
      0,
    );
    assert.ok(guess.some((line) => line.startsWith("Make one guess")));
    assert.ok(guess.includes("  Back to How to play"));
    assert.equal(itemAt(terminal.frames, -1)[0], "How to play");
  });

  test("Ctrl+C in an action leaves the program", async () => {
    const terminal = new FakeKeyTerminal(["enter", "interrupt"]);
    assert.equal(await runHowToPlay(terminal, session), EXIT);
  });
});
