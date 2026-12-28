// An interactive guess: the client is player 1 and guesses, and the bots
// respond at once. It is the engine's tutorial of the guess: one main turn,
// and every set is shown at the end. The engine checks the guess, judges every
// response and says what the client may see.
import { GuessAction } from "mystery-game-engine";

import { guessGame, sizesOf } from "../shared/game/client-games.ts";
import {
  announceOwnSet,
  reportGuessGameEnd,
  showGuessGame,
} from "../shared/game/guess-game.ts";
import { readItems } from "../shared/game/read-items.ts";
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
 * await playGuess({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1 }, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {Promise<void>}
 */
export async function playGuess(options, context) {
  const { terminal } = context;
  const session = startGame(guessGame(sizesOf(options)), context);
  if (session === null) {
    return;
  }
  const end = await playGame(session, context, {
    askMove: () => askForGuess(terminal),
    showView: (view) =>
      showGuessGame(view, context, () => announceOwnSet(view, terminal)),
    invalidKey: "guess.invalid",
  });
  if (end === null) {
    terminal.print(text("guess.noGuess"));
    return;
  }
  await reportGuessGameEnd(end, context);
}

/**
 * @param {import("../program/commands.js").Terminal} terminal
 * @returns {Promise<{ kind: object, move: number[] } | null>}
 */
async function askForGuess(terminal) {
  const guess = await askUntilRead(
    terminal,
    "guess.prompt",
    "play.notNumbers",
    readItems,
  );
  return guess === null ? null : { kind: GuessAction, move: guess };
}
