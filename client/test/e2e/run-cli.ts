// Runs bin/mystery.ts as a child process and collects what it prints.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

const CLI_PATH = fileURLToPath(
  new URL("../../bin/mystery.ts", import.meta.url),
);

/** What the CLI printed, and how it ended. */
export type CliRun = {
  readonly stdout: string;
  readonly stderr: string;
  /** Null when a signal ended it. */
  readonly code: number | null;
};

/** A line typed on the real clock. */
export type TypedStep = {
  /** The text to wait for. */
  readonly after: string;
  /** Milliseconds from then until the line is typed. */
  readonly wait: number;
  readonly line: string;
};

/** @param input Typed into stdin, then stdin is closed. */
export function runCli(
  args: readonly string[],
  input: string = "",
): Promise<CliRun> {
  return runTyping(args, (cli) => cli.stdin.end(input));
}

/**
 * Runs the CLI and types each line on the real clock, a number of
 * milliseconds after the CLI printed a text: for the cases of a time limit.
 * Each step waits for its text after the one before it. stdin closes after
 * the last line.
 */
export function runCliOnTheClock(
  args: readonly string[],
  steps: readonly TypedStep[],
): Promise<CliRun> {
  return runTyping(args, async (cli, output) => {
    let from = 0;
    for (const { after, wait, line } of steps) {
      from = (await printed(cli, output, after, from)) + after.length;
      await sleep(wait);
      cli.stdin.write(`${line}\n`);
    }
    cli.stdin.end();
  });
}

/**
 * @param output What the CLI printed so far.
 * @returns Where the text starts once it is printed, or -1
 *   when the CLI ended without printing it.
 */
async function printed(
  cli: ChildProcessWithoutNullStreams,
  output: () => string,
  text: string,
  from: number,
): Promise<number> {
  while (!output().includes(text, from) && cli.exitCode === null) {
    await sleep(50);
  }
  return output().indexOf(text, from);
}

function sleep(ms: number): Promise<void> {
  return new Promise((wake) => setTimeout(wake, ms));
}

function runTyping(
  args: readonly string[],
  type: (cli: ChildProcessWithoutNullStreams, output: () => string) => unknown,
): Promise<CliRun> {
  return new Promise((resolve, reject) => {
    // The menu and shell --keys animate, with emoji; the tests run without.
    const env = {
      ...process.env,
      MYSTERY_ANIMATION: "off",
      MYSTERY_EMOJI: "off",
    };
    const cli = spawn(process.execPath, [CLI_PATH, ...args], { env });
    let stdout = "";
    let stderr = "";
    cli.stdout.on("data", (chunk) => (stdout += chunk));
    cli.stderr.on("data", (chunk) => (stderr += chunk));
    cli.on("error", reject);
    cli.on("close", (code) => resolve({ stdout, stderr, code }));
    type(cli, () => stdout);
  });
}

export function countLines(text: string, pattern: RegExp): number {
  return text.split("\n").filter((line) => pattern.test(line)).length;
}

/**
 * What a pattern finds in a text: its group, or all of it without one.
 *
 * @throws {Error} When it finds nothing.
 */
export function firstMatch(text: string, pattern: RegExp): string {
  const match = pattern.exec(text);
  if (match === null) {
    throw new Error(`expected ${pattern} in: ${text}`);
  }
  return match[1] ?? match[0];
}
