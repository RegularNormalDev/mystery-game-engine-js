// The games the client plays, as blocks of the engine's settings (D98): each
// one is the complete game with some blocks changed. The client is the only
// player of its own; the engine's bots play the other positions.
import {
  FinalAnswerAction,
  GuessAction,
  completeGame,
  createTimeLimits,
} from "mystery-game-engine";

/** The one player ID of the client. */
export const CLIENT_ID = "client";

/**
 * @typedef {object} GameSizes
 * @property {number} globalSize
 * @property {number} finalAnswerSetSize
 * @property {number} playerCount The client and the bots together.
 * @property {number} playerSetSize
 */

/**
 * The blocks of a whole game that the client chooses besides the sizes. A
 * block left out stays open: the engine draws the seat, and there is no time
 * limit.
 *
 * @typedef {object} PlayBlocks
 * @property {number | null} position The client's position, or null for a random one.
 * @property {number | null} turnTime Seconds for a main turn, or null.
 * @property {number | null} responseTime Seconds for a response, or null for the turn time.
 */

/**
 * A scenario or a scale run always sits the client at position 1, with no
 * time limit, so its reports read the same for a seed.
 *
 * @type {PlayBlocks}
 */
export const SCENARIO_BLOCKS = Object.freeze({
  position: 1,
  turnTime: null,
  responseTime: null,
});

/**
 * The blocks typed in the options of a command or a menu screen. With
 * animation, each time limit also gets the seconds the animation may take,
 * so it never eats the client's time; no limit stays none.
 *
 * @example
 * playBlocksOf({ position: 2, "turn-time": 30 }); // { position: 2, turnTime: 30, responseTime: 30 }
 *
 * @param {Partial<import("../command-line/arguments.js").CommandOptions>} options
 * @param {import("../view/animation.js").TimeAllowance} [allowance] None by default.
 * @returns {PlayBlocks}
 */
export function playBlocksOf(options, allowance = { turn: 0, response: 0 }) {
  const turnTime = options["turn-time"] ?? null;
  const responseTime = options["response-time"] ?? turnTime;
  return {
    position: options.position ?? null,
    turnTime: plusAllowance(turnTime, allowance.turn),
    responseTime: plusAllowance(responseTime, allowance.response),
  };
}

/**
 * Only a limit the engine accepts gets the allowance: 0 or less stays as it
 * is, so the engine still refuses it (settings are never silently fixed).
 *
 * @param {number | null} seconds Null for no limit.
 * @param {number} allowance
 * @returns {number | null}
 */
function plusAllowance(seconds, allowance) {
  return seconds === null || seconds <= 0 ? seconds : seconds + allowance;
}

/**
 * @param {object} game
 * @param {PlayBlocks} blocks
 * @returns {object} The game with the blocks of the client.
 */
function withBlocks(game, { position, turnTime, responseTime }) {
  return {
    ...game,
    chosenPositions: position === null ? null : [position],
    timeLimits: createTimeLimits(turnTime, responseTime ?? turnTime),
  };
}

/**
 * The sizes typed in the options of a command or a menu screen.
 *
 * @example
 * sizesOf({ global: 10, "final-answer-set": 3, players: 4, "player-set": 1 });
 *
 * @param {import("../command-line/arguments.js").CommandOptions} options
 * @returns {GameSizes}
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
 * @param {GameSizes | null} sizes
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
 * The complete game against bots.
 *
 * @example
 * matchGame({ globalSize: 10, finalAnswerSetSize: 2, playerCount: 3, playerSetSize: 2 }, playBlocksOf({}));
 *
 * @param {GameSizes | null} sizes Null for a scale run.
 * @param {PlayBlocks} blocks
 * @returns {object} The settings.
 */
export function matchGame(sizes, blocks) {
  return withBlocks(sizedGame(sizes), blocks);
}

/**
 * Only Final Answers, until somebody wins.
 *
 * @example
 * finalAnswerGame(sizes, SCENARIO_BLOCKS).mainActions; // [FinalAnswerAction]
 *
 * @param {GameSizes | null} sizes Null for a scale run.
 * @param {PlayBlocks} blocks
 * @returns {object} The settings.
 */
export function finalAnswerGame(sizes, blocks) {
  const game = { ...sizedGame(sizes), mainActions: [FinalAnswerAction] };
  return withBlocks(game, blocks);
}

/**
 * The complete game, as the options of a command or a menu screen set it.
 *
 * @example
 * matchGameOf({ ...defaultOptions(false), position: 2 }).chosenPositions; // [2]
 *
 * @param {import("../command-line/arguments.js").CommandOptions} options
 * @param {import("../view/animation.js").TimeAllowance} [allowance] Added to the time limits.
 * @returns {object} The settings.
 */
export function matchGameOf(options, allowance) {
  return matchGame(sizesOf(options), playBlocksOf(options, allowance));
}

/**
 * The game of only Final Answers, as the options set it.
 *
 * @example
 * finalAnswerGameOf(defaultOptions(false)).chosenPositions; // null: a random seat
 *
 * @param {import("../command-line/arguments.js").CommandOptions} options
 * @param {import("../view/animation.js").TimeAllowance} [allowance] Added to the time limits.
 * @returns {object} The settings.
 */
export function finalAnswerGameOf(options, allowance) {
  return finalAnswerGame(sizesOf(options), playBlocksOf(options, allowance));
}

/**
 * A tutorial of the guess: the client guesses at position 1.
 *
 * @example
 * guessGame(sizes).mainTurnLimit; // 1
 *
 * @param {GameSizes | null} sizes Null for a scale run.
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
 * @param {GameSizes | null} sizes Null for a scale run.
 * @returns {object} The settings.
 */
export function guessingResponseGame(sizes) {
  return guessTutorial(sizes, 2);
}

/**
 * One main turn, and every set is shown at the end.
 *
 * @param {GameSizes | null} sizes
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
