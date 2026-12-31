// Spec: prototype/deliverable5/interaction4/scale-run
// Only for testing: the same game, played once for each combination of sizes
// (D107). It is one more client of game-session, like an app; only its report
// looks inside the session, to have every set and every full outcome. No rule
// of the game is here, and it names no action: the settings say what is played.
import {
  positionOfPlayer,
  sendMove,
  startGameSession,
  viewFor,
} from "../game/game-session.ts";
import { isGameOver, positionsToActIn } from "../game/session-view.ts";
import { setSizesOf } from "../game/game-settings.ts";
import { copyOf } from "../shared/copy.ts";
import { entryAt } from "../shared/entry-at.ts";
import { isInvalid, neverInvalid } from "../shared/verdict.ts";
import type { GameSession } from "../game/game-session.ts";
import type { SessionView } from "../game/session-view.ts";
import type { GameSettings } from "../game/game-settings.ts";
import type { Partition } from "../item/item-collection.ts";
import type { SetSizes } from "../item/item-distribution.ts";
import type { PlayedTurn, Player } from "../match/match.ts";
import type { Invalid } from "../shared/verdict.ts";

/** Four lists; one game for each combination. */
export type SizesToTry = {
  /** Null: the total follows the other sizes. */
  readonly globalSizes: readonly (number | null)[];
  readonly finalAnswerSetSizes: readonly number[];
  /** Players of the client and bots together. */
  readonly playerCounts: readonly number[];
  readonly playerSetSizes: readonly number[];
};

/**
 * What the test sends for a player of the client. It can look at every set,
 * which a real player never sees, so a test can aim.
 */
export type ClientMoveFor = (
  view: SessionView,
  partition: Partition,
) => unknown;

export const ReportStatus = Object.freeze({
  Completed: "Completed",
  Invalid: "Invalid",
} as const);

/** How one game of a scale run went. */
export type GameReport = CompletedReport | InvalidReport;

/** A game that was played to its end. */
export type CompletedReport = {
  readonly sizes: SetSizes;
  readonly status: typeof ReportStatus.Completed;
  readonly reason: null;
  /** Every set. */
  readonly partition: Partition;
  /** Every main turn, with its full outcome. */
  readonly playedTurns: readonly PlayedTurn[];
  /** Every player with their status. */
  readonly players: readonly Player[];
  /** Of each player of the client at the end, in the order of their IDs. */
  readonly views: readonly SessionView[];
};

/** A game that could not be played to its end: only the reason is known. */
export type InvalidReport = {
  readonly sizes: SetSizes;
  readonly status: typeof ReportStatus.Invalid;
  readonly reason: string;
  readonly partition: null;
  readonly playedTurns: null;
  readonly players: null;
  readonly views: null;
};

/** The sizes of one game of the run. */
type SizesOfRun = Omit<SetSizes, "globalSize"> & {
  /** Null: it follows the other sizes. */
  readonly globalSize: number | null;
};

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
 *   playerCounts: [2, 3], playerSetSizes: [2] }, clientMoveFor, seed);
 *
 * @param seed Of every game of the run.
 * @returns In the order of the lists, the first one outermost.
 */
export function runScale(
  settings: GameSettings,
  sizesToTry: SizesToTry,
  clientMoveFor: ClientMoveFor,
  seed: string,
): readonly GameReport[] {
  return combinationsOf(sizesToTry).map((sizes) =>
    runGame(sizedSettings(settings, sizes), clientMoveFor, seed),
  );
}

/**
 * One game, played to its end. An invalid move of the client stops it there.
 *
 * @example
 * runGame(completeGame(["a"]), clientMoveFor, seed).status; // "Completed"
 *
 * @param seed Of the game: one that validateSeed accepts.
 */
export function runGame(
  settings: GameSettings,
  clientMoveFor: ClientMoveFor,
  seed: string,
): GameReport {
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
 */
export function invalidReport(
  settings: GameSettings,
  reason: string,
): InvalidReport {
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
 */
function playClientTurn(
  session: GameSession,
  clientMoveFor: ClientMoveFor,
): SessionView | Invalid {
  const position = entryAt(positionsToActIn(session), 0);
  const acting = session.settings.playerIds.filter(
    (each) => positionOfPlayer(session, each) === position,
  );
  const playerId = entryAt(acting, 0);
  const view = neverInvalid(viewFor(session, playerId, NOW));
  const move = clientMoveFor(view, copyOf(session.partition));
  return sendMove(session, playerId, move, NOW);
}

function completedReport(session: GameSession): CompletedReport {
  const { settings, partition, match } = session;
  return {
    sizes: setSizesOf(settings),
    status: ReportStatus.Completed,
    reason: null,
    partition: copyOf(partition),
    playedTurns: copyOf(match.playedTurns),
    players: copyOf(match.players),
    views: settings.playerIds.map((playerId) =>
      neverInvalid(viewFor(session, playerId, NOW)),
    ),
  };
}

/** @returns A copy with these sizes. */
function sizedSettings(
  settings: GameSettings,
  sizes: SizesOfRun,
): GameSettings {
  return {
    ...settings,
    globalSize: sizes.globalSize,
    finalAnswerSetSize: sizes.finalAnswerSetSize,
    playerSetSize: sizes.playerSetSize,
    botCount: sizes.playerCount - settings.playerIds.length,
  };
}

function combinationsOf(sizesToTry: SizesToTry): readonly SizesOfRun[] {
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
