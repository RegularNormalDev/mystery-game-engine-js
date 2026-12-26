// The games the client plays, as blocks of the engine's settings (D98): each
// one is the complete game with some blocks changed. The client is the only
// player of its own; the engine's bots play the other positions.
import {
  FinalAnswerAction,
  GuessAction,
  completeGame,
} from "mystery-game-engine";

/** The one player ID of the client. */
export const CLIENT_ID = "client";

/**
 * @typedef {object} RoundSizes
 * @property {number} globalSize
 * @property {number} finalAnswerSetSize
 * @property {number} playerCount The client and the bots together.
 * @property {number} playerSetSize
 */

/**
 * The sizes typed in the options of a command or a menu screen.
 *
 * @example
 * sizesOf({ global: 10, "final-answer-set": 3, players: 4, "player-set": 1 });
 *
 * @param {import("../command-line/arguments.js").CommandOptions} options
 * @returns {RoundSizes}
 */
export function sizesOf(options) {
  return {
    globalSize: options.global,
    finalAnswerSetSize: options["final-answer-set"],
    playerCount: options.players,
    playerSetSize: options["player-set"],
  };
}

/**
 * The blocks of a game for these sizes: the other players are bots. A scale
 * run sets the sizes of each of its games, so it passes none.
 *
 * @param {RoundSizes | null} sizes
 * @returns {object}
 */
function sizedGame(sizes) {
  const game = completeGame([CLIENT_ID]);
  if (sizes === null) {
    return game;
  }
  return {
    ...game,
    botCount: sizes.playerCount - 1,
    globalSize: sizes.globalSize,
    finalAnswerSetSize: sizes.finalAnswerSetSize,
    playerSetSize: sizes.playerSetSize,
  };
}

/**
 * A whole match against bots, with the client at position 1.
 *
 * @example
 * matchGame({ globalSize: 10, finalAnswerSetSize: 2, playerCount: 3, playerSetSize: 2 });
 *
 * @param {RoundSizes | null} sizes Null for a scale run.
 * @returns {object} The settings.
 */
export function matchGame(sizes) {
  return { ...sizedGame(sizes), chosenPositions: [1] };
}

/**
 * Only Final Answers, until somebody wins, with the client at position 1.
 *
 * @example
 * finalAnswerGame(sizes).mainActions; // [FinalAnswerAction]
 *
 * @param {RoundSizes | null} sizes Null for a scale run.
 * @returns {object} The settings.
 */
export function finalAnswerGame(sizes) {
  return {
    ...sizedGame(sizes),
    mainActions: [FinalAnswerAction],
    chosenPositions: [1],
  };
}

/**
 * A tutorial of the guess: the client guesses at position 1.
 *
 * @example
 * guessGame(sizes).mainTurnLimit; // 1
 *
 * @param {RoundSizes | null} sizes Null for a scale run.
 * @returns {object} The settings.
 */
export function guessGame(sizes) {
  return guessTutorial(sizes, 1);
}

/**
 * A tutorial of the guessing response: a bot guesses at position 1, and the
 * client is the first to respond, at 2.
 *
 * @example
 * guessingResponseGame(sizes).chosenPositions; // [2]
 *
 * @param {RoundSizes | null} sizes Null for a scale run.
 * @returns {object} The settings.
 */
export function guessingResponseGame(sizes) {
  return guessTutorial(sizes, 2);
}

/**
 * One main turn, and every set is shown at the end.
 *
 * @param {RoundSizes | null} sizes
 * @param {number} position The client's.
 * @returns {object}
 */
function guessTutorial(sizes, position) {
  return {
    ...sizedGame(sizes),
    mainActions: [GuessAction],
    chosenPositions: [position],
    mainTurnLimit: 1,
    showSetsAtEnd: true,
  };
}

/**
 * The same game with lists of sizes, as runScale takes them.
 *
 * @example
 * sizesToTryOf({ global: [5, 10], "final-answer-set": [2], players: [3], "player-set": [1] });
 *
 * @param {import("../command-line/arguments.js").CommandOptions} options Sizes are lists.
 * @returns {{ globalSizes: number[], finalAnswerSetSizes: number[], playerCounts: number[], playerSetSizes: number[] }}
 */
export function sizesToTryOf(options) {
  const listOf = (value) => (Array.isArray(value) ? value : [value]);
  return {
    globalSizes: listOf(options.global),
    finalAnswerSetSizes: listOf(options["final-answer-set"]),
    playerCounts: listOf(options.players),
    playerSetSizes: listOf(options["player-set"]),
  };
}
