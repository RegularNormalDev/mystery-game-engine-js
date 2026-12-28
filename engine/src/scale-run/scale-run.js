// Spec: prototype/deliverable4/interaction5/scale-run
// Only for testing: the same game, played once for each combination of sizes
// (D107). It is one more client of game-session, like an app; only its report
// looks inside the session, to have every set and every full outcome. No rule
// of the game is here, and it names no action: the settings say what is played.
import {
  isGameOver,
  positionsToActIn,
  sendMove,
  startGameSession,
  viewFor,
} from "../game/game-session.js";
import { setSizesOf } from "../game/game-settings.js";
import { copyOf } from "../shared/copy.ts";
import { isInvalid } from "../shared/verdict.ts";

/** @typedef {import("../game/game-session.js").GameSession} GameSession */
/** @typedef {import("../game/game-session.js").SessionView} SessionView */
/** @typedef {import("../game/game-settings.js").GameSettings} GameSettings */
/** @typedef {import("../item/item-collection.ts").Partition} Partition */
/** @typedef {import("../item/item-distribution.ts").SetSizes} SetSizes */
/** @typedef {import("../match/match.js").Player} Player */
/** @typedef {import("../match/match.js").PlayedTurn} PlayedTurn */
/**
 * @typedef {object} SizesToTry Four lists; one game for each combination.
 * @property {(number | null)[]} globalSizes Null: the total follows the other sizes.
 * @property {number[]} finalAnswerSetSizes
 * @property {number[]} playerCounts Players of the client and bots together.
 * @property {number[]} playerSetSizes
 */
/**
 * What the test sends for a player of the client. It can look at every set,
 * which a real player never sees, so a test can aim.
 *
 * @typedef {(view: SessionView, partition: Partition) => unknown} ClientMoveFor
 */
/**
 * @typedef {object} GameReport How one game of a scale run went.
 * @property {SetSizes} sizes
 * @property {"Completed" | "Invalid"} status
 * @property {string | null} reason Only when it is Invalid. Then the rest is null.
 * @property {Partition | null} partition Every set.
 * @property {PlayedTurn[] | null} playedTurns Every main turn, with its full outcome.
 * @property {Player[] | null} players Every player with their status.
 * @property {SessionView[] | null} views Of each player of the client at the
 *   end, in the order of their IDs.
 */

export const ReportStatus = Object.freeze({
  Completed: "Completed",
  Invalid: "Invalid",
});

/** The time never passes in a run, so no time limit ever ends. */
const NOW = 0;

/**
 * Plays the game of these settings once for each combination of sizes. To try
 * a number of players, only the number of bots changes. Every game starts
 * with the seed of the run (D118), so the same run gives the same reports if
 * clientMoveFor always chooses the same, and any game can be repeated on its
 * own.
 *
 * @example
 * runScale(settings, { globalSizes: [null], finalAnswerSetSizes: [2],
 *   playerCounts: [2, 3], playerSetSizes: [2] }, clientMoveFor, 5);
 *
 * @param {GameSettings} settings
 * @param {SizesToTry} sizesToTry
 * @param {ClientMoveFor} clientMoveFor
 * @param {unknown} seed The first random state of every game of the run.
 * @returns {GameReport[]} In the order of the lists, the first one outermost.
 */
export function runScale(settings, sizesToTry, clientMoveFor, seed) {
  return combinationsOf(sizesToTry).map((sizes) =>
    runGame(sizedSettings(settings, sizes), clientMoveFor, seed),
  );
}

/**
 * One game, played to its end. An invalid move of the client stops it there.
 *
 * @example
 * runGame(completeGame(["a"]), clientMoveFor, 5).status; // "Completed"
 *
 * @param {GameSettings} settings
 * @param {ClientMoveFor} clientMoveFor
 * @param {unknown} seed The first random state of the game.
 * @returns {GameReport}
 */
export function runGame(settings, clientMoveFor, seed) {
  const session = startGameSession(settings, NOW, seed);
  if (isInvalid(session)) {
    return invalidReport(settings, session.reason);
  }
  while (!isGameOver(session)) {
    const answer = playClientTurn(session, clientMoveFor);
    if (isInvalid(answer)) {
      return invalidReport(settings, answer.reason);
    }
  }
  return completedReport(session);
}

/**
 * The report of a game that could not be played to its end.
 *
 * @example
 * invalidReport(settings, "repeated player ID").status; // "Invalid"
 *
 * @param {GameSettings} settings
 * @param {string} reason
 * @returns {GameReport}
 */
export function invalidReport(settings, reason) {
  return {
    sizes: setSizesOf(settings),
    status: ReportStatus.Invalid,
    reason,
    partition: null,
    playedTurns: null,
    players: null,
    views: null,
  };
}

/**
 * Whoever must act is always a player of the client: the bots have already
 * acted.
 *
 * @param {GameSession} session
 * @param {ClientMoveFor} clientMoveFor
 * @returns {SessionView | import("../shared/verdict.ts").Invalid}
 */
function playClientTurn(session, clientMoveFor) {
  const [position] = positionsToActIn(session);
  const { playerId } = session.seats.find((seat) => seat.position === position);
  const view = viewFor(session, playerId, NOW);
  const move = clientMoveFor(view, copyOf(session.partition));
  return sendMove(session, playerId, move, NOW);
}

/**
 * @param {GameSession} session
 * @returns {GameReport}
 */
function completedReport(session) {
  const { settings, partition, match } = session;
  return {
    sizes: setSizesOf(settings),
    status: ReportStatus.Completed,
    reason: null,
    partition: copyOf(partition),
    playedTurns: copyOf(match.playedTurns),
    players: copyOf(match.players),
    views: settings.playerIds.map((playerId) =>
      viewFor(session, playerId, NOW),
    ),
  };
}

/**
 * @param {GameSettings} settings
 * @param {import("../item/item-distribution.ts").SetSizes} sizes
 * @returns {GameSettings} A copy with these sizes.
 */
function sizedSettings(settings, sizes) {
  return {
    ...settings,
    globalSize: sizes.globalSize,
    finalAnswerSetSize: sizes.finalAnswerSetSize,
    playerSetSize: sizes.playerSetSize,
    botCount: sizes.playerCount - settings.playerIds.length,
  };
}

/**
 * @param {SizesToTry} sizesToTry
 * @returns {{ globalSize: number | null, finalAnswerSetSize: number, playerCount: number, playerSetSize: number }[]}
 */
function combinationsOf(sizesToTry) {
  const { globalSizes, finalAnswerSetSizes, playerCounts, playerSetSizes } =
    sizesToTry;
  return globalSizes.flatMap((globalSize) =>
    finalAnswerSetSizes.flatMap((finalAnswerSetSize) =>
      playerCounts.flatMap((playerCount) =>
        playerSetSizes.map((playerSetSize) => ({
          globalSize,
          finalAnswerSetSize,
          playerCount,
          playerSetSize,
        })),
      ),
    ),
  );
}
