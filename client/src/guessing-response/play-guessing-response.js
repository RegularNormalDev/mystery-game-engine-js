// An interactive guessing response: a bot guesses at random as player 1, and
// the client is player 2, the first to respond. It is the engine's tutorial
// of the guessing response: one main turn, and every set is shown at the
// end. The engine judges every response and says what the client may see.
import { guessingResponseGame, sizesOf } from "../shared/game/client-games.ts";
import { formatItems } from "../shared/view/formatting.ts";
import {
  announceOwnSet,
  reportGuessGameEnd,
  showGuessGame,
} from "../shared/game/guess-game.ts";
import { readResponse } from "../shared/game/read-items.ts";
import {
  askUntilRead,
  playGame,
  startGame,
} from "../shared/game/session-game.ts";
import { text } from "../shared/view/texts.ts";

/** @typedef {import("../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../shared/command-line/arguments.ts").CommandOptions} CommandOptions */
/** @typedef {import("../shared/game/session-game.ts").SessionView} SessionView */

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
  const session = startGame(settings, context);
  if (session === null) {
    return;
  }
  const end = await playGame(session, context, {
    askMove: () => askForResponse(terminal),
    showView: (view) =>
      showGuessGame(view, context, () => announceGuess(view, terminal)),
    invalidKey: "guessingResponse.invalid",
  });
  if (end === null) {
    terminal.print(text("guessingResponse.noResponse"));
    return;
  }
  await reportGuessGameEnd(end, context);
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
