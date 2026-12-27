// The guessing response flow of the scenario and scale commands: the
// engine's tutorial of the guessing response, played by runScale with a
// ready-made client response.
import { runScale } from "mystery-game-engine";

import {
  guessingResponseGame,
  sizesToTryOf,
} from "../shared/round/client-games.js";
import {
  formatGuessingResponseReport,
  formatGuessingResponseResult,
} from "./guessing-response-output.js";
import { clientResponseFor } from "./responses.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../program/commands.js").CommandContext} CommandContext */

/**
 * @example
 * guessingResponseScenario(parseCommandLine(["scenario", "--flow", "guessing-response"]).options,
 *   context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 */
export function guessingResponseScenario(options, context) {
  const [report] = runGuessingResponseGames(options, context);
  context.debugLog("scenario.result", { report });
  context.terminal.print(
    [
      text("guessingResponse.scenario", {
        globalSize: options.global,
        playerCount: options.players,
        finalAnswerSetSize: options["final-answer-set"],
        playerSetSize: options["player-set"],
        response: options.response,
      }),
      ...formatGuessingResponseResult(report),
    ].join("\n"),
  );
}

/**
 * @example
 * guessingResponseScale(parseCommandLine(["scale", "--flow", "guessing-response"]).options,
 *   context);
 *
 * @param {CommandOptions} options Sizes are lists.
 * @param {CommandContext} context
 */
export function guessingResponseScale(options, context) {
  const reports = runGuessingResponseGames(options, context);
  context.debugLog("scale.result", { rows: reports.length });
  context.terminal.print(formatGuessingResponseReport(reports).join("\n"));
}

/**
 * One game for each combination of sizes. A bot guesses, and the client
 * responds first, from what its view shows.
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {ReturnType<typeof runScale>}
 * @throws {Error} For an unknown response name.
 */
function runGuessingResponseGames(options, context) {
  const responseFor = clientResponseFor(options.response);
  const clientMoveFor = ({ player }) =>
    responseFor(player.playerSet, player.subTurn.mainMove);
  return runScale(
    guessingResponseGame(null),
    sizesToTryOf(options),
    clientMoveFor,
    context.randomInteger,
  );
}
