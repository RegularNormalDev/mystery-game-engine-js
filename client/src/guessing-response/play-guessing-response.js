// An interactive guessing response: a bot guesses at random as player 1, and
// the client is player 2, the first to respond. It is the engine's tutorial
// of the guessing response: one main turn, and every set is shown at the
// end. The engine judges every response and says what the client may see.
import { guessingResponseGame, sizesOf } from "../shared/round/client-games.js";
import { formatItems } from "../shared/view/formatting.js";
import {
  announceOwnSet,
  reportGuessRoundEnd,
  showGuessRound,
} from "../shared/round/guess-round.js";
import { readResponse } from "../shared/round/read-items.js";
import {
  askUntilRead,
  playRound,
  startRound,
} from "../shared/round/session-round.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../shared/round/session-round.js").SessionView} SessionView */

/**
 * @example
 * await playGuessingResponse({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1 }, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {Promise<void>}
 */
export async function playGuessingResponse(options, context) {
  const { terminal } = context;
  const settings = guessingResponseGame(sizesOf(options));
  const session = startRound(settings, context);
  if (session === null) {
    return;
  }
  const end = await playRound(session, context, {
    askMove: () => askForResponse(terminal),
    showView: (view) =>
      showGuessRound(view, context, () => announceGuess(view, terminal)),
    invalidKey: "guessingResponse.invalid",
  });
  if (end === null) {
    terminal.print(text("guessingResponse.noResponse"));
    return;
  }
  await reportGuessRoundEnd(end, context);
}

/**
 * The client's own set, and the guess of the bot they respond to.
 *
 * @param {SessionView} view
 * @param {import("../program/commands.js").Terminal} terminal
 */
function announceGuess(view, terminal) {
  announceOwnSet(view, terminal);
  const guess = formatItems(view.player.subTurn.mainMove);
  terminal.print(text("result.guess", { items: guess }));
}

/**
 * @param {import("../program/commands.js").Terminal} terminal
 * @returns {Promise<unknown | null>} Null when input ended.
 */
function askForResponse(terminal) {
  return askUntilRead(
    terminal,
    "guessingResponse.prompt",
    "guessingResponse.notAnItem",
    readResponse,
  );
}
