import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { MATCH_SCREEN } from "../../../src/match/match-screen.js";
import { runFlowScreen } from "../../../src/shared/menu/flow-screen.js";
import { FakeKeyTerminal } from "../../support/fake-key-terminal.js";
import { makeContext } from "../../support/menu-session.js";

describe("MATCH_SCREEN", () => {
  test("offers the sizes, the position and the time limits", () => {
    assert.deepEqual(
      MATCH_SCREEN.fields.map(({ name }) => name),
      [
        "global",
        "players",
        "final-answer-set",
        "player-set",
        "position",
        "turn-time",
        "response-time",
        "seed",
        "debug",
      ],
    );
  });

  test("an empty position is random, and an empty time limit is off", async () => {
    const terminal = new FakeKeyTerminal(["escape"], []);
    await runFlowScreen(terminal, MATCH_SCREEN, { makeContext });
    const summary = terminal.frames[0].find((line) =>
      line.includes("Position"),
    );
    assert.match(
      summary,
      /Position random · Turn time off · no limit · Response time off · no limit/,
    );
  });

  test("plays a match from the menu", async () => {
    const terminal = new FakeKeyTerminal(["enter", "escape"], []);
    await runFlowScreen(terminal, MATCH_SCREEN, { makeContext });
    // The menu draws the seed, so the bots may win before the user is asked.
    const ended = (line) =>
      line === "No move: the match stopped." || line.startsWith("Winner:");
    assert.ok(terminal.lines.some(ended));
    assert.ok(
      terminal.lines.some((line) =>
        line.startsWith("Repeat: mystery play-match --global 10"),
      ),
    );
  });

  // Play match → Settings, then down to Turn time.
  const TO_TURN_TIME = ["down", "enter", ...Array(5).fill("down")];

  /**
   * @param {string[]} keys Pressed on Turn time.
   * @returns {Promise<string[]>} The last Settings screen.
   */
  async function timeRows(keys) {
    const terminal = new FakeKeyTerminal([...TO_TURN_TIME, ...keys], []);
    await runFlowScreen(terminal, MATCH_SCREEN, { makeContext });
    const settings = terminal.frames.filter((frame) =>
      frame.some((line) => line.includes("Response time")),
    );
    return settings.at(-1).filter((line) => line.includes(" time "));
  }

  test("the times are presets, shown with their length", async () => {
    const rows = await timeRows([]);
    assert.match(rows[0], /^> Turn time +< off · no limit >$/);
    assert.match(rows[1], /^ {2}Response time +off · no limit$/);
  });

  test("a limited turn pulls a response of Off down to it", async () => {
    const rows = await timeRows(["right"]);
    assert.match(rows[0], /^> Turn time +< slow · 2 minutes >$/);
    assert.match(rows[1], /^ {2}Response time +slow · 2 minutes$/);
  });

  test("a response of Off pushes the turn to Off", async () => {
    // Turn time Medium pulls the response to Medium; then the response back to Off.
    const rows = await timeRows(["right", "right", "down", "left", "left"]);
    assert.match(rows[0], /Turn time +off · no limit$/);
    assert.match(rows[1], /Response time +< off · no limit >$/);
  });

  test("a response longer than the turn pushes the turn up", async () => {
    // Turn time Fast pulls the response to Fast; then the response to Medium.
    const rows = await timeRows(["right", "right", "right", "down", "left"]);
    assert.match(rows[0], /Turn time +medium · 60 seconds$/);
    assert.match(rows[1], /Response time +< medium · 60 seconds >$/);
  });

  test("a turn shorter than the response pulls the response down", async () => {
    // Response time Fast, then Turn time from Off down to Turbo.
    const response = ["down", "right", "right", "right"];
    const rows = await timeRows([...response, "up", ...Array(4).fill("right")]);
    assert.match(rows[0], /Turn time +< turbo · 15 seconds >$/);
    assert.match(rows[1], /Response time +turbo · 15 seconds$/);
  });
});
