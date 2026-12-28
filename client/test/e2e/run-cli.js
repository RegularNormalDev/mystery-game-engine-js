// Runs bin/mystery.js as a child process and collects what it prints.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const CLI_PATH = fileURLToPath(
  new URL("../../bin/mystery.js", import.meta.url),
);

/**
 * @param {string[]} args
 * @param {string} [input] Typed into stdin, then stdin is closed.
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export function runCli(args, input = "") {
  return runTyping(args, (cli) => cli.stdin.end(input));
}

/**
 * Runs the CLI and types each line on the real clock, a number of
 * milliseconds after the CLI printed a text: for the cases of a time limit.
 * Each step waits for its text after the one before it. stdin closes after
 * the last line.
 *
 * @param {string[]} args
 * @param {{ after: string, wait: number, line: string }[]} steps
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export function runCliOnTheClock(args, steps) {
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
 * @param {import("node:child_process").ChildProcess} cli
 * @param {() => string} output What the CLI printed so far.
 * @param {string} text
 * @param {number} from
 * @returns {Promise<number>} Where the text starts once it is printed, or -1
 *   when the CLI ended without printing it.
 */
async function printed(cli, output, text, from) {
  while (!output().includes(text, from) && cli.exitCode === null) {
    await sleep(50);
  }
  return output().indexOf(text, from);
}

/** @param {number} ms */
function sleep(ms) {
  return new Promise((wake) => setTimeout(wake, ms));
}

/**
 * @param {string[]} args
 * @param {(cli: import("node:child_process").ChildProcess, output: () => string) => unknown} type
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
function runTyping(args, type) {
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

/**
 * @param {string} text
 * @param {RegExp} pattern
 * @returns {number}
 */
export function countLines(text, pattern) {
  return text.split("\n").filter((line) => pattern.test(line)).length;
}
