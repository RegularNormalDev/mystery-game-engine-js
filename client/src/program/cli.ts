// Runs the client: one command from the command line, or the interactive
// shell when no command is given.
import {
  parseCommandLine,
  splitLine,
} from "../shared/command-line/arguments.ts";
import { runCommand } from "./commands.ts";
import { createDebugLog } from "./debug-log.ts";
import { runMenuSession } from "../menus/home-menu.ts";
import { createKeyTerminal } from "../shared/terminal/key-terminal.ts";
import { createLineTerminal } from "../shared/terminal/line-terminal.ts";
import { seedOf } from "../shared/game/seed.ts";
import { secondsNow } from "../shared/game/clock.ts";
import {
  NO_ANIMATION,
  createAnimationSetting,
  speedOf,
} from "../shared/view/animation.ts";
import { messageOf } from "../shared/message-of.ts";
import { text } from "../shared/view/texts.ts";
import type { MenuSession } from "../menus/home-menu.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";
import type { AnimationSetting } from "../shared/view/animation.ts";
import type { KeyInput } from "../shared/terminal/key-queue.ts";
import type { KeyTerminal } from "../shared/terminal/key-terminal.ts";
import type { CommandContext, Terminal } from "./commands.ts";
import type { Writable } from "node:stream";

/** A terminal may carry the animation setting of the games played on it. */
type PacedTerminal = Terminal & { readonly animation?: AnimationSetting };

type WriteLine = (line: string) => void;

type PacedKeyTerminal = KeyTerminal & { readonly animation: AnimationSetting };

/** What a program run reads and writes. */
type Streams = {
  readonly input: KeyInput;
  readonly output: Writable;
  readonly writeError: WriteLine;
  /** MYSTERY_ANIMATION=off turns the animation off. */
  readonly env?: Readonly<Record<string, string | undefined>>;
};

const EXIT_WORD = "exit";
const EXIT_WORDS = [EXIT_WORD, "quit"];
const BACK_WORD = "back";
const USAGE_ERROR_CODE = 2;

/**
 * Runs one command and reports a usage error on the error stream.
 *
 * @example
 * await runOnce(["scenario", "--seed", "3"], terminal, writeError); // 0
 *
 * @param writeError Also receives the JSON debug lines.
 * @returns The process exit code.
 */
export async function runOnce(
  words: readonly string[],
  terminal: PacedTerminal,
  writeError: WriteLine,
): Promise<number> {
  try {
    return (await runWords(words, terminal, writeError)) ?? 0;
  } catch (error) {
    writeError(`${text("shell.error", { message: messageOf(error) })}\n`);
    return USAGE_ERROR_CODE;
  }
}

type ShellOptions = {
  /** Then "back" returns to the menu. */
  readonly fromMenu?: boolean;
};

/**
 * Reads commands until "exit", "quit" or the end of input, which leave the
 * program, or until "back" when the shell was opened from the menu. Errors
 * are shown and the shell stays open.
 *
 * @example
 * await runShell(terminal, (line) => process.stderr.write(line)); // "exit"
 *
 * @returns What the user asked for.
 */
export async function runShell(
  terminal: PacedTerminal,
  writeDebugLine: WriteLine,
  { fromMenu = false }: ShellOptions = {},
): Promise<"exit" | "back"> {
  terminal.print(shellBanner(fromMenu));
  for (;;) {
    const answer = await terminal.ask(text("shell.prompt"));
    // The end of the input leaves, as if exit was typed.
    const line = typeof answer === "string" ? answer : EXIT_WORD;
    const leave = shellLeave(line, fromMenu);
    if (leave !== null) {
      return leave;
    }
    await runShellLine(line, terminal, writeDebugLine);
  }
}

function shellBanner(fromMenu: boolean): string {
  return text(fromMenu ? "shell.bannerFromMenu" : "shell.banner");
}

/** @returns Null when the shell goes on. */
function shellLeave(line: string, fromMenu: boolean): "exit" | "back" | null {
  if (EXIT_WORDS.includes(line.trim())) {
    return "exit";
  }
  return fromMenu && line.trim() === BACK_WORD ? "back" : null;
}

/** An empty line does nothing. */
async function runShellLine(
  line: string,
  terminal: PacedTerminal,
  writeDebugLine: WriteLine,
): Promise<void> {
  if (line.trim() === "") {
    return;
  }
  try {
    await runWords(splitLine(line), terminal, writeDebugLine);
  } catch (error) {
    terminal.print(text("shell.error", { message: messageOf(error) }));
  }
}

async function runWords(
  words: readonly string[],
  terminal: PacedTerminal,
  writeDebugLine: WriteLine,
): Promise<number | undefined> {
  const commandLine = parseCommandLine(words);
  const { seed, debug } = commandLine.options;
  return runCommand(
    commandLine,
    commandContext(terminal, { seed, debug }, writeDebugLine),
  );
}

function commandContext(
  terminal: PacedTerminal,
  { seed, debug }: Pick<CommandOptions, "seed" | "debug">,
  writeDebugLine: WriteLine,
): CommandContext {
  return {
    terminal,
    seed: seedOf(seed),
    debugLog: createDebugLog(debug, writeDebugLine),
    now: secondsNow,
    animation: terminal.animation?.current() ?? NO_ANIMATION,
  };
}

/**
 * Runs the program as started: the arrow-key menu for a user at a terminal,
 * the typed shell on a pipe, or one command. See client/CLAUDE.md, "Entry".
 *
 * @example
 * process.exitCode = await runProgram(process.argv.slice(2), { input: process.stdin, output: process.stdout, writeError });
 *
 * @param words The arguments after the program name.
 * @returns The process exit code.
 */
export async function runProgram(
  words: readonly string[],
  streams: Streams,
): Promise<number> {
  const { input, output, writeError } = streams;
  const { start, keys } = chooseEntry(words, input.isTTY === true);
  if (start === "menu") {
    const terminal = openKeyTerminal(streams);
    const session = menuSession(terminal, writeError);
    return thenClose(terminal, () => runMenuSession(terminal, session));
  }
  const terminal = keys
    ? openKeyTerminal(streams)
    : createLineTerminal(input, output);
  return thenClose(terminal, () =>
    start === "shell"
      ? runShell(terminal, writeError)
      : runOnce(words, terminal, writeError),
  );
}

/** @returns The exit code of the run; 0 when it gives none. */
async function thenClose(
  terminal: { readonly close: () => void },
  run: () => Promise<unknown>,
): Promise<number> {
  try {
    const code = await run();
    return typeof code === "number" ? code : 0;
  } finally {
    terminal.close();
  }
}

type Entry = {
  readonly start: "menu" | "shell" | "command";
  /** Whether the client reads single keys. */
  readonly keys: boolean;
};

/**
 * @param atTerminal True when stdin is a terminal and not a pipe.
 * @returns A bad command line is left to runOnce, which reports it.
 */
function chooseEntry(words: readonly string[], atTerminal: boolean): Entry {
  const { command, keys } = readEntryWords(words);
  if (words.length === 0) {
    return atTerminal
      ? { start: "menu", keys: true }
      : { start: "shell", keys: false };
  }
  if (command === "menu") {
    return { start: "menu", keys: true };
  }
  return { start: command === "shell" ? "shell" : "command", keys };
}

function readEntryWords(words: readonly string[]): {
  readonly command: string;
  readonly keys: boolean;
} {
  try {
    const { command, options } = parseCommandLine(words);
    return { command, keys: options.keys };
  } catch {
    return { command: "", keys: false };
  }
}

/** @param writeError Also receives the JSON debug lines. */
function menuSession(
  terminal: PacedKeyTerminal,
  writeError: WriteLine,
): MenuSession {
  return {
    makeContext: (seed, _terminal, debug) =>
      commandContext(terminal, { seed, debug }, writeError),
    runTypedShell: () => runShell(terminal, writeError, { fromMenu: true }),
    animation: terminal.animation,
  };
}

/**
 * The key terminal draws the lines itself, so it can animate them: there,
 * at the speed MYSTERY_ANIMATION names (off, slow, normal, fast; Normal when
 * left out), with emoji unless MYSTERY_EMOJI is "off"; the home menu's
 * Settings change both. A plain pipe never is.
 */
function openKeyTerminal({
  input,
  output,
  env = {},
}: Streams): PacedKeyTerminal {
  return {
    ...createKeyTerminal(input, output),
    animation: createAnimationSetting(speedOf(env.MYSTERY_ANIMATION), {
      emoji: env.MYSTERY_EMOJI !== "off",
    }),
  };
}
