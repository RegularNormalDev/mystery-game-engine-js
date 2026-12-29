// Runs one command as it is typed, on a fake terminal.
import { AlwaysLowest } from "mystery-game-engine";

import { runCommand } from "../../src/program/commands.ts";
import { parseCommandLine } from "../../src/shared/command-line/arguments.ts";
import { FakeTerminal } from "./fake-terminal.ts";
import { makeContext } from "./menu-session.ts";

export type TypedRun = {
  readonly lines: readonly string[];
  readonly exitCode: number | undefined;
};

/**
 * @example
 * await runTyped("judge", "--global 9 --correct 1 --final-answer 1");
 *
 * @param line The arguments of the command.
 */
export async function runTyped(
  command: string,
  line: string,
): Promise<TypedRun> {
  const terminal = new FakeTerminal();
  const words = line.split(" ").filter(Boolean);
  const exitCode = await runCommand(
    parseCommandLine([command, ...words]),
    makeContext(AlwaysLowest, terminal),
  );
  return { lines: terminal.lines, exitCode };
}
