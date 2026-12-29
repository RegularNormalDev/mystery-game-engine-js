// Starts the reviewer as a new process, so it always has a fresh context. Any
// agent CLI works: the command is a setting, not code.
import { spawnSync } from "node:child_process";

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const REPORT_START = "## Verdict";

/** The contents of review/reviewer.json. */
export type ReviewerConfig = {
  /** What to call it; the command when not set. */
  readonly name?: string;
  /** How to set it up, for the message when it is not. */
  readonly setup?: string;
  /** The agent's executable; empty when not set up. */
  readonly command: string;
  /** Its arguments, such as a read-only sandbox flag. */
  readonly args: readonly string[];
  /** How the prompt is given. */
  readonly promptVia: "stdin" | "argument";
  /** Passed as --model; the CLI's default when not set. */
  readonly model?: string;
  /**
   * How many times to start it when it prints no report; 1 when not set. A
   * headless agent that is denied one command can print nothing at all, and
   * the next run may not ask for that command.
   */
  readonly attempts?: number;
};

/** How the reviewer ended, and what it printed. */
export type ReviewerRun = {
  readonly exitCode: number;
  readonly output: string;
};

/** @throws {Error} When the reviewer cannot start. */
function startOnce(
  { command, args, promptVia, model }: ReviewerConfig,
  prompt: string,
  cwd: string,
): ReviewerRun {
  const viaArgument = promptVia === "argument";
  const fullArgs = model ? ["--model", model, ...args] : args;
  const result = spawnSync(
    command,
    viaArgument ? [...fullArgs, prompt] : fullArgs,
    {
      cwd,
      input: viaArgument ? undefined : prompt,
      encoding: "utf8",
      maxBuffer: MAX_OUTPUT_BYTES,
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  if (result.error) {
    throw new Error(
      `Cannot start the reviewer "${command}": ${result.error.message}`,
    );
  }
  return { exitCode: result.status ?? 1, output: result.stdout };
}

/**
 * @example
 * runReviewer({ command: "agent", args: ["--read-only"], promptVia: "stdin" }, prompt, root); // { exitCode: 0, output: "# Report…" }
 *
 * @param cwd Where the reviewer runs: the repository root.
 * @returns The last time it ran.
 * @throws {Error} When no reviewer is configured or it cannot start.
 */
export function runReviewer(
  config: ReviewerConfig,
  prompt: string,
  cwd: string,
): ReviewerRun {
  if (config.command === "") {
    throw new Error(
      'No reviewer is configured. Install your agent\'s CLI, then set "command", "args" and "promptVia" in review/reviewer.json.',
    );
  }
  let result = startOnce(config, prompt, cwd);
  for (let run = 1; run < (config.attempts ?? 1); run += 1) {
    if (result.exitCode !== 0 || result.output.includes(REPORT_START)) break;
    result = startOnce(config, prompt, cwd);
  }
  return result;
}
