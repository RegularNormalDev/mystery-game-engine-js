import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";

import { runProgram } from "../../../src/program/cli.js";

/**
 * @param {string[]} words
 * @param {string} typed Everything typed, ended by the end of input.
 * @param {boolean} [isTTY]
 * @param {Record<string, string>} [env] Animation is off unless a test asks.
 * @returns {Promise<{ code: number, out: string, err: string }>}
 */
async function run(
  words,
  typed,
  isTTY = false,
  env = { MYSTERY_ANIMATION: "off" },
) {
  const input = new PassThrough();
  input.isTTY = isTTY;
  input.setRawMode = () => {};
  const output = new PassThrough();
  let out = "";
  let err = "";
  output.on("data", (chunk) => (out += chunk));
  input.end(typed);
  const code = await runProgram(words, {
    input,
    output,
    writeError: (line) => (err += line),
    env,
  });
  return { code, out, err };
}

const DOWN = "\u001b[B";
const CTRL_C = "\u0003";

describe("runProgram", () => {
  test("no arguments on a pipe is the typed shell", async () => {
    const { code, out } = await run([], "help\nexit\n");
    assert.equal(code, 0);
    assert.match(out, /mystery> /);
    assert.match(out, /Commands:/);
  });

  test("no arguments at a terminal opens the menu", async () => {
    const { code, out } = await run([], CTRL_C, true);
    assert.equal(code, 0);
    assert.match(out, /Mystery game client/);
    assert.match(out, /^> Play\r?$/m);
  });

  test("menu opens the menu even on a pipe", async () => {
    const { out } = await run(["menu"], DOWN + "\u0003");
    assert.match(out, /> How to play/);
  });

  test("the menu plays a round with arrows and Enter", async () => {
    // How to play, Final Answer, Play; then Esc back to the home menu, and out.
    const keys = [DOWN, "\r", "\r", "\r", "4 5 6\r"]
      .concat(["\u001b", "\u001b", "\u001b"])
      .join("");
    const { out } = await run(["menu"], keys);
    // The seat is drawn: the bots may finish before the client is asked,
    // so only what every round prints is checked.
    assert.match(out, /Pick 3 items\. You are player \d of 4\./);
    assert.match(out, /Repeat: mystery play-final-answer/);
  });

  test("back in the menu's command line returns to the menu", async () => {
    const keys = [DOWN, DOWN, DOWN, "\r", "help\r", "back\r", CTRL_C].join("");
    const { code, out } = await run(["menu"], keys);
    assert.equal(code, 0);
    assert.match(
      out,
      /Command line\. Type help for the commands, back for the menu, exit to leave\./,
    );
    assert.match(out, /back +Back to the menu/);
    assert.ok(
      out.lastIndexOf("What do you want to do?") > out.indexOf("Commands:"),
    );
  });

  test("exit in the menu's command line leaves the program", async () => {
    const keys = [DOWN, DOWN, DOWN, "\r", "exit\r"].join("");
    const { code, out } = await run(["menu"], keys);
    assert.equal(code, 0);
    const banner = out.indexOf("Command line. Type help");
    assert.ok(banner > 0);
    assert.equal(out.indexOf("What do you want to do?", banner), -1);
  });

  test("shell --keys reads typed lines through the key reader", async () => {
    const { out } = await run(["shell", "--keys"], "help\rexit\r");
    assert.match(out, /mystery> help/);
    assert.match(out, /Commands:/);
  });

  test("one command runs once and gives its exit code", async () => {
    const ok = await run(["scenario", "--seed", "3"], "");
    assert.equal(ok.code, 0);
    const bad = await run(["scenario", "--players", "two"], "");
    assert.equal(bad.code, 2);
    assert.match(bad.err, /expected a whole number/);
  });
});

describe("animation", () => {
  const match = "play-match --seed 4 --players 2 --position 1 --turn-time 60";
  // On the key terminal a match waits for Enter after its welcome.
  const typed = `${match}\r\ranswer 1 2 3\rexit\r`;

  test("the key terminal counts the time down on the prompt", async () => {
    const { out } = await run(["shell", "--keys"], typed, false, {
      MYSTERY_ANIMATION: "fast",
    });
    // 60 s, and 4 s that the animation may take (2 players, Fast).
    assert.match(out, /\[64s\] Your turn/);
    assert.doesNotMatch(out, /You have 60 seconds/);
    assert.match(out, /Winner: player 2/);
  });

  test("MYSTERY_ANIMATION=off prints the time left once", async () => {
    const { out } = await run(["shell", "--keys"], typed);
    assert.match(out, /You have 60 seconds/);
    assert.doesNotMatch(out, /\[60s\]/);
  });

  test("a plain pipe is never animated", async () => {
    const { out } = await run(["shell"], `${match}\nanswer 1 2 3\n`, false, {});
    assert.match(out, /You have 60 seconds/);
  });
});
