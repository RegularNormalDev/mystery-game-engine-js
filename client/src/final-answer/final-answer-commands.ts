// The final answer flow of the scenario and scale commands: the engine's game
// of only Final Answers, played by runScale with a ready-made client answer.
import { FinalAnswerAction, runScale } from "mystery-game-engine";

import { clientAnswerFor } from "./answers.ts";
import {
  SCENARIO_BLOCKS,
  finalAnswerGame,
  sizesToTryOf,
} from "../shared/game/client-games.ts";
import {
  formatScaleReport,
  formatScenarioReport,
} from "./final-answer-output.ts";
import type { ClientMoveFor, GameReport } from "mystery-game-engine";
import { entryAt } from "../shared/entry-at.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext } from "../program/commands.ts";
import type {
  CommandOptions,
  ScaleOptions,
} from "../shared/command-line/arguments.ts";

/**
 * @example
 * finalAnswerScenario(parseCommandLine(["scenario"]).options, context);
 */
export function finalAnswerScenario(
  options: CommandOptions,
  context: CommandContext,
): void {
  const report = entryAt(runFinalAnswerGames(options, context), 0);
  context.debugLog("scenario.result", { report });
  context.terminal.print(
    [
      text("finalAnswer.scenario", {
        globalSize: options.global,
        finalAnswerSetSize: options["final-answer-set"],
        playerCount: options.players,
        answer: options.answer,
      }),
      ...formatScenarioReport(report),
    ].join("\n"),
  );
}

/**
 * @example
 * finalAnswerScale(parseCommandLine(["scale"]).options, context);
 */
export function finalAnswerScale(
  options: ScaleOptions,
  context: CommandContext,
): void {
  const reports = runFinalAnswerGames(options, context);
  context.debugLog("scale.result", { rows: reports.length });
  context.terminal.print(formatScaleReport(reports).join("\n"));
}

/**
 * One game for each combination of sizes. The client gives its answer at
 * once, as position 1, built from the Final Answer Set that a test may see.
 *
 * @throws {Error} For an unknown answer name.
 */
function runFinalAnswerGames(
  options: CommandOptions | ScaleOptions,
  context: CommandContext,
): readonly GameReport[] {
  const answerFor = clientAnswerFor(options.answer);
  // The engine puts the Final Answer Set first.
  const clientMoveFor: ClientMoveFor = (_view, { subsets }) => ({
    kind: FinalAnswerAction,
    move: answerFor(entryAt(subsets, 0).items),
  });
  return runScale(
    finalAnswerGame(null, SCENARIO_BLOCKS),
    sizesToTryOf(options),
    clientMoveFor,
    context.seed,
  );
}
