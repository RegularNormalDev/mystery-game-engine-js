// An interactive guess: the client is player 1 and guesses, and the bots
// respond at once. It is the engine's tutorial of the guess: one main turn,
// and every set is shown at the end. The engine checks the guess, judges every
// response and says what the client may see.
import { GuessAction } from "mystery-game-engine";

import { guessGame, sizesOf } from "../shared/round/client-games.js";
import {
  announceOwnSet,
  reportGuessRoundEnd,
  showGuessRound,
} from "../shared/round/guess-round.js";
import { readItems } from "../shared/round/read-items.js";
import {
  askUntilRead,
  playRound,
  startRound,
} from "../shared/round/session-round.js";
import { text } from "../shared/texts.js";

/** @typedef {import("../commands.js").CommandContext} CommandContext */
/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../shared/round/session-round.js").SessionView} SessionView */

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
  const session = startRound(guessGame(sizesOf(options)), context);
  if (session === null) {
    return;
  }
  const end = await playRound(session, context, {
    askMove: () => askForGuess(terminal),
    showView: (view) =>
      showGuessRound(view, terminal, () =>
        announceOwnSet(view, "guess.youArePlayer", terminal),
      ),
    invalidKey: "guess.invalid",
  });
  if (end === null) {
    terminal.print(text("guess.noGuess"));
    return;
  }
  reportGuessRoundEnd(end, context);
}

/**
 * @param {import("../commands.js").Terminal} terminal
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
