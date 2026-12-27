// The final answer flow of the scenario and scale commands: the engine's game
// of only Final Answers, played by runScale with a ready-made client answer.
import {
  FinalAnswerAction,
  SubsetKind,
  findSubset,
  runScale,
} from "mystery-game-engine";

import { clientAnswerFor } from "./answers.js";
import {
  SCENARIO_BLOCKS,
  finalAnswerGame,
  sizesToTryOf,
} from "../shared/round/client-games.js";
import {
  formatScaleReport,
  formatScenarioReport,
} from "./final-answer-output.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../program/commands.js").CommandContext} CommandContext */

/**
 * @example
 * finalAnswerScenario(parseCommandLine(["scenario"]).options, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 */
export function finalAnswerScenario(options, context) {
  const [report] = runFinalAnswerGames(options, context);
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
 *
 * @param {CommandOptions} options Sizes are lists.
 * @param {CommandContext} context
 */
export function finalAnswerScale(options, context) {
  const reports = runFinalAnswerGames(options, context);
  context.debugLog("scale.result", { rows: reports.length });
  context.terminal.print(formatScaleReport(reports).join("\n"));
}

/**
 * One game for each combination of sizes. The client gives its answer at
 * once, as position 1, built from the Final Answer Set that a test may see.
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {ReturnType<typeof runScale>}
 * @throws {Error} For an unknown answer name.
 */
function runFinalAnswerGames(options, context) {
  const answerFor = clientAnswerFor(options.answer);
  const clientMoveFor = (view, partition) => ({
    kind: FinalAnswerAction,
    move: answerFor(findSubset(partition, SubsetKind.FinalAnswerSet).items),
  });
  return runScale(
    finalAnswerGame(null, SCENARIO_BLOCKS),
    sizesToTryOf(options),
    clientMoveFor,
    context.randomInteger,
  );
}
