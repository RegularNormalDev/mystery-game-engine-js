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
    cli.stdin.end(input);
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
