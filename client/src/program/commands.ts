// The client's commands. Each one calls the engine's public API; none of them
// holds a game rule.
import {
  finalAnswerScale,
  finalAnswerScenario,
} from "../final-answer/final-answer-commands.ts";
import {
  guessingResponseScale,
  guessingResponseScenario,
} from "../guessing-response/guessing-response-commands.ts";
import { playMatch } from "../match/play-match.ts";
import { showGameSettings } from "../match/settings-output.ts";
import { playGuess } from "../guess/play-guess.ts";
import { judgeFinalAnswer } from "../final-answer/judge.ts";
import { playFinalAnswerMatch } from "../final-answer/play-final-answer.ts";
import { partitionItems } from "../item-collection/partition.ts";
import { playGuessingResponse } from "../guessing-response/play-guessing-response.ts";
import { respondToGuess } from "../guessing-response/respond.ts";
import { isForScale } from "../shared/command-line/arguments.ts";
import { ownValue } from "../shared/command-line/own-value.ts";
import { text } from "../shared/view/texts.ts";
import type {
  CommandLine,
  CommandOptions,
  ScaleOptions,
} from "../shared/command-line/arguments.ts";
import type { RandomState } from "mystery-game-engine";
import type { Answer, Timer } from "../shared/terminal/key-terminal.ts";
import type { Animation } from "../shared/view/animation.ts";
import type { DebugLog } from "./debug-log.ts";

/** Where a command reads and writes. */
export type Terminal = {
  readonly print: (text: string) => void;
  /** Writes without ending the line. */
  readonly write: (text: string) => void;
  /**
   * Null at end of input. Only the key terminal draws the timer, and gives
   * TIME_UP when it runs out.
   */
  readonly ask: (prompt: string, timer?: Timer) => Promise<Answer>;
};

export type CommandContext = {
  readonly terminal: Terminal;
  /**
   * The engine's seed: every random choice of the game follows from it, so the
   * same seed repeats the game.
   */
  readonly seed: RandomState;
  readonly debugLog: DebugLog;
  /** The time in seconds, for the time limits. */
  readonly now: () => number;
  /** How the output of a game is paced. */
  readonly animation: Animation;
};

/** What it returns is the exit code when it is a number, also in a promise. */
type Runner<Options> = (options: Options, context: CommandContext) => unknown;

const commands: Readonly<Record<string, Runner<CommandOptions>>> = {
  "play-final-answer": playFinalAnswerMatch,
  "play-guessing-response": playGuessingResponse,
  "play-guess": playGuess,
  "play-match": playMatch,
  settings: showGameSettings,
  scenario: byFlow({
    "final-answer": finalAnswerScenario,
    "guessing-response": guessingResponseScenario,
  }),
  judge: judgeFinalAnswer,
  respond: respondToGuess,
  partition: partitionItems,
  help: (_options, { terminal }) => {
    terminal.print(text("help"));
  },
};
/** The only command whose sizes are lists. */
const runScaleCommand = byFlow<ScaleOptions>({
  "final-answer": finalAnswerScale,
  "guessing-response": guessingResponseScale,
});

/**
 * Runs one parsed command.
 *
 * @example
 * await runCommand(parseCommandLine(["scenario", "--seed", "1"]), context);
 *
 * @returns An exit code when the command asks for one.
 * @throws {Error} For an unknown command.
 */
export async function runCommand(
  commandLine: CommandLine,
  context: CommandContext,
): Promise<number | undefined> {
  const { command, options } = commandLine;
  const run = runnerOf(commandLine);
  if (run === undefined) {
    throw new Error(text("errors.unknownCommand", { command }));
  }
  context.debugLog("command.start", { command, options });
  const result = await run(context);
  return typeof result === "number" ? result : undefined;
}

/** @returns Undefined for an unknown command. */
function runnerOf({
  command,
  options,
}: CommandLine): ((context: CommandContext) => unknown) | undefined {
  if (isForScale(options)) {
    return (context) => runScaleCommand(options, context);
  }
  const runner = ownValue(commands, command);
  return runner && ((context) => runner(options, context));
}

/** Picks the runner of the flow the user chose. */
function byFlow<Options extends CommandOptions | ScaleOptions>(
  runners: Readonly<Record<string, Runner<Options>>>,
): Runner<Options> {
  return (options, context) => {
    const runner = ownValue(runners, options.flow);
    if (!runner) {
      const names = Object.keys(runners).join(", ");
      throw new Error(
        text("errors.unknownFlow", { flow: options.flow, names }),
      );
    }
    return runner(options, context);
  };
}
