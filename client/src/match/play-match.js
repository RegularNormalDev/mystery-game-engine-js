// An interactive match: the client is player 1 and picks a guess or a Final
// Answer on each turn, and responds to the guesses of the bots. The engine's
// game session plays it, bots included; this file only asks and reports.
import { matchGame, sizesOf } from "../shared/round/client-games.js";
import { formatItems } from "../shared/formatting.js";
import { announceOwnSet } from "../shared/round/guess-round.js";
import {
  askUntilRead,
  newTurnPrinter,
  playRound,
  reportWinner,
  startRound,
} from "../shared/round/session-round.js";
import { text } from "../shared/texts.js";
import { MOVE_INPUTS } from "./moves.js";
import { formatTurn } from "./match-output.js";

/** @typedef {import("../commands.js").CommandContext} CommandContext */
/** @typedef {import("../commands.js").Terminal} Terminal */
/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../shared/round/session-round.js").SessionView} SessionView */

/**
 * @example
 * await playMatch({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1, seed: 7 }, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {Promise<void>}
 */
export async function playMatch(options, context) {
  const { terminal } = context;
  const session = startRound(matchGame(sizesOf(options)), context);
  if (session === null) {
    return;
  }
  const end = await playRound(session, context, {
    askMove: (view) => askForMove(view, terminal),
    showView: newTurnPrinter(
      (view) => announceOwnSet(view, "match.youArePlayer", terminal),
      (turn) => terminal.print(formatTurn(turn)),
    ),
    invalidKey: "match.invalid",
  });
  if (end === null) {
    terminal.print(text("match.noMove"));
    return;
  }
  reportWinner(end, context);
}

/**
 * A main action on the client's own turn; a response when a bot guessed.
 *
 * @param {SessionView} view
 * @param {Terminal} terminal
 * @returns {Promise<unknown | null>} Null when input ended.
 */
function askForMove({ player }, terminal) {
  const { subTurn } = player;
  const input = MOVE_INPUTS[subTurn === null ? "action" : "response"];
  if (subTurn !== null) {
    const position = subTurn.mainAction.actorPosition;
    const items = formatItems(subTurn.mainMove);
    terminal.print(text("match.asked", { position, items }));
  }
  return askUntilRead(terminal, input.prompt, input.hint, input.read);
}
