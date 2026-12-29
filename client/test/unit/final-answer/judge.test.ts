import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { runCommand } from "../../../src/program/commands.ts";
import { defaultOptions } from "../../../src/shared/command-line/arguments.ts";
import { FakeTerminal } from "../../support/fake-terminal.ts";
import { AlwaysLowest } from "mystery-game-engine";
import { itemAt } from "../../support/item-at.ts";
import { makeContext } from "../../support/menu-session.ts";

const GLOBAL_SIZE = 9;

async function judge(
  correct: readonly number[] | undefined,
  finalAnswer: readonly number[] | undefined,
  global: number = GLOBAL_SIZE,
) {
  const terminal = new FakeTerminal();
  const exitCode = await runCommand(
    {
      command: "judge",
      options: { ...defaultOptions(), global, correct, finalAnswer },
    },
    makeContext(AlwaysLowest, terminal),
  );
  return { lines: terminal.lines, exitCode };
}

describe("judge", () => {
  test("a correct answer in any order shows Correct and Won", async () => {
    const { lines, exitCode } = await judge([1, 3, 9], [9, 1, 3]);
    assert.deepEqual(lines, [
      "Final Answer Set: 1 3 9",
      "Final answer: 9 1 3",
      "Verdict: Correct",
      "Outcome: Won",
    ]);
    assert.equal(exitCode, undefined);
  });

  test("an incorrect answer shows Incorrect and Lost", async () => {
    const { lines } = await judge([1, 3, 9], [1, 3, 8]);
    assert.ok(lines.includes("Verdict: Incorrect"));
    assert.ok(lines.includes("Outcome: Lost"));
  });

  test("an invalid answer shows the engine's reason and no verdict", async () => {
    const { lines } = await judge([1, 3, 9], []);
    assert.ok(lines.includes("Invalid answer: empty answer"));
    assert.ok(!lines.some((line) => /^(Verdict|Outcome):/.test(line)));
  });

  test("an item outside the Global Item Set is invalid", async () => {
    const { lines } = await judge([1, 3, 9], [1, 3, 99]);
    assert.ok(
      lines.includes("Invalid answer: item is not in the global item set"),
    );
  });

  test("a Final Answer Set the engine refuses is not judged, exit code 1", async () => {
    const { lines, exitCode } = await judge([1, 1, 3], [1, 3, 9]);
    assert.match(itemAt(lines, -1), /^Cannot judge: /);
    assert.equal(exitCode, 1);
  });

  test("a Global Item Set that breaks its precondition exits with 1", async () => {
    const { lines, exitCode } = await judge([1], [1], 2);
    assert.match(
      itemAt(lines, -1),
      /^Precondition failed: global item set must have at least 3 items/,
    );
    assert.equal(exitCode, 1);
  });

  test("both lists are required", async () => {
    await assert.rejects(judge([1], undefined), {
      message: "judge needs --correct and --final-answer",
    });
  });
});
