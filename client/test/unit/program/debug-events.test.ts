import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { defaultOptions } from "../../../src/shared/command-line/arguments.ts";
import { runCommand } from "../../../src/program/commands.ts";
import { FakeTerminal } from "../../support/fake-terminal.ts";
import { makeContext } from "../../support/menu-session.ts";
import { AlwaysLowest } from "mystery-game-engine";

async function startOf(command: string) {
  const events: Record<string, unknown>[] = [];
  const context = {
    ...makeContext(AlwaysLowest, new FakeTerminal()),
    debugLog: (event: string, fields?: Record<string, unknown>) =>
      events.push({ event, ...fields }),
  };
  await runCommand({ command, options: defaultOptions() }, context);
  return events.find(({ event }) => event === "play.start");
}

describe("the play.start debug event", () => {
  // With the lowest values the items are distributed in order, from 1. Every
  // player holds an item, also in the final answer game (D106).
  const cases: readonly (readonly [string, readonly number[]])[] = [
    ["play-final-answer", [8, 9, 10]],
    ["play-guessing-response", [8, 9, 10]],
    ["play-guess", [8, 9, 10]],
  ];
  for (const [command, remaining] of cases) {
    test(`of ${command} has the Remaining Item Set`, async () => {
      const start = await startOf(command);
      assert.deepEqual(start?.remainingItemSet, remaining);
    });
  }
});
