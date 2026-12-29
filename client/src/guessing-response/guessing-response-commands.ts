// The guessing response flow of the scenario and scale commands: the
// engine's tutorial of the guessing response, played by runScale with a
// ready-made client response.
import { runScale } from "mystery-game-engine";

import {
  guessingResponseGame,
  sizesToTryOf,
} from "../shared/game/client-games.ts";
import {
  formatGuessingResponseReport,
  formatGuessingScenarioReport,
} from "./guessing-response-output.ts";
import { clientResponseFor } from "./responses.ts";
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
 * guessingResponseScenario(parseCommandLine(["scenario", "--flow", "guessing-response"]).options,
 *   context);
 */
export function guessingResponseScenario(
  options: CommandOptions,
  context: CommandContext,
): void {
  const report = entryAt(runGuessingResponseGames(options, context), 0);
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
      ...formatGuessingScenarioReport(report),
    ].join("\n"),
  );
}

/**
 * @example
 * guessingResponseScale(parseCommandLine(["scale", "--flow", "guessing-response"]).options,
 *   context);
 */
export function guessingResponseScale(
  options: ScaleOptions,
  context: CommandContext,
): void {
  const reports = runGuessingResponseGames(options, context);
  context.debugLog("scale.result", { rows: reports.length });
  context.terminal.print(formatGuessingResponseReport(reports).join("\n"));
}

/**
 * One game for each combination of sizes. A bot guesses, and the client
 * responds first, from what its view shows.
 *
 * @throws {Error} For an unknown response name.
 */
function runGuessingResponseGames(
  options: CommandOptions | ScaleOptions,
  context: CommandContext,
): readonly GameReport[] {
  const responseFor = clientResponseFor(options.response);
  const clientMoveFor: ClientMoveFor = ({ player }) => responseFor(player);
  return runScale(
    guessingResponseGame(null),
    sizesToTryOf(options),
    clientMoveFor,
    context.seed,
  );
}
