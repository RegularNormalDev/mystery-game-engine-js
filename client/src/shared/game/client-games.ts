// The games the client plays, as blocks of the engine's settings (D98): each
// one is the complete game with some blocks changed. The client is the only
// player of its own; the engine's bots play the other positions.
import {
  FinalAnswerAction,
  GuessAction,
  completeGame,
  createTimeLimits,
} from "mystery-game-engine";
import { isForScale } from "../command-line/arguments.ts";
import type {
  CommandOptions,
  ScaleOptions,
  SizeOptions,
} from "../command-line/arguments.ts";
import type { GameSettings, SizesToTry } from "mystery-game-engine";
import type { TimeAllowance } from "../view/animation.ts";

/** The one player ID of the client. */
export const CLIENT_ID = "client";

export type GameSizes = {
  readonly globalSize: number;
  readonly finalAnswerSetSize: number;
  /** The client and the bots together. */
  readonly playerCount: number;
  readonly playerSetSize: number;
};

/**
 * The blocks of a whole game that the client chooses besides the sizes. A
 * block left out stays open: the engine draws the seat, and there is no time
 * limit.
 */
export type PlayBlocks = {
  /** The client's position, or null for a random one. */
  readonly position: number | null;
  /** Seconds for a main turn, or null. */
  readonly turnTime: number | null;
  /** Seconds for a response, or null for the turn time. */
  readonly responseTime: number | null;
};

/**
 * A scenario or a scale run always sits the client at position 1, with no
 * time limit, so its reports read the same for a seed.
 */
export const SCENARIO_BLOCKS: PlayBlocks = Object.freeze({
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
 * @param allowance None by default.
 */
export function playBlocksOf(
  options: Partial<CommandOptions>,
  allowance: TimeAllowance = { turn: 0, response: 0 },
): PlayBlocks {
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
 * @param seconds Null for no limit.
 */
function plusAllowance(
  seconds: number | null,
  allowance: number,
): number | null {
  return seconds === null || seconds <= 0 ? seconds : seconds + allowance;
}

/** @returns The game with the blocks of the client. */
function withBlocks(
  game: GameSettings,
  { position, turnTime, responseTime }: PlayBlocks,
): GameSettings {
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
 */
export function sizesOf(options: CommandOptions): GameSizes {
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
 */
function sizedGame(sizes: GameSizes | null): GameSettings {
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
 * @param sizes Null for a scale run.
 * @returns The settings.
 */
export function matchGame(
  sizes: GameSizes | null,
  blocks: PlayBlocks,
): GameSettings {
  return withBlocks(sizedGame(sizes), blocks);
}

/**
 * Only Final Answers, until somebody wins.
 *
 * @example
 * finalAnswerGame(sizes, SCENARIO_BLOCKS).mainActions; // [FinalAnswerAction]
 *
 * @param sizes Null for a scale run.
 * @returns The settings.
 */
export function finalAnswerGame(
  sizes: GameSizes | null,
  blocks: PlayBlocks,
): GameSettings {
  const game = { ...sizedGame(sizes), mainActions: [FinalAnswerAction] };
  return withBlocks(game, blocks);
}

/**
 * The complete game, as the options of a command or a menu screen set it.
 *
 * @example
 * matchGameOf({ ...defaultOptions(), position: 2 }).chosenPositions; // [2]
 *
 * @param allowance Added to the time limits.
 * @returns The settings.
 */
export function matchGameOf(
  options: CommandOptions,
  allowance?: TimeAllowance,
): GameSettings {
  return matchGame(sizesOf(options), playBlocksOf(options, allowance));
}

/**
 * The game of only Final Answers, as the options set it.
 *
 * @example
 * finalAnswerGameOf(defaultOptions()).chosenPositions; // null: a random seat
 *
 * @param allowance Added to the time limits.
 * @returns The settings.
 */
export function finalAnswerGameOf(
  options: CommandOptions,
  allowance?: TimeAllowance,
): GameSettings {
  return finalAnswerGame(sizesOf(options), playBlocksOf(options, allowance));
}

/**
 * A tutorial of the guess: the client guesses at position 1.
 *
 * @example
 * guessGame(sizes).mainTurnLimit; // 1
 *
 * @param sizes Null for a scale run.
 * @returns The settings.
 */
export function guessGame(sizes: GameSizes | null): GameSettings {
  return guessTutorial(sizes, 1);
}

/**
 * A tutorial of the guessing response: a bot guesses at position 1, and the
 * client is the first to respond, at 2.
 *
 * @example
 * guessingResponseGame(sizes).chosenPositions; // [2]
 *
 * @param sizes Null for a scale run.
 * @returns The settings.
 */
export function guessingResponseGame(sizes: GameSizes | null): GameSettings {
  return guessTutorial(sizes, 2);
}

/**
 * One main turn, and every set is shown at the end.
 *
 * @param position The client's.
 */
function guessTutorial(
  sizes: GameSizes | null,
  position: number,
): GameSettings {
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
 */
export function sizesToTryOf(
  options: ScaleOptions | CommandOptions,
): SizesToTry {
  const sizes = isForScale(options) ? options : listsOf(options);
  return {
    globalSizes: sizes.global,
    finalAnswerSetSizes: sizes["final-answer-set"],
    playerCounts: sizes.players,
    playerSetSizes: sizes["player-set"],
  };
}

/** One game is a scale run with one size of each. */
function listsOf(options: CommandOptions): SizeOptions<readonly number[]> {
  return {
    global: [options.global],
    "final-answer-set": [options["final-answer-set"]],
    players: [options.players],
    "player-set": [options["player-set"]],
  };
}
