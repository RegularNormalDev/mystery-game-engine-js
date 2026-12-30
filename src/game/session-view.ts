// Spec: prototype/deliverable5/interaction4/game/game-session
// What can be read from a session without changing it: whether the game is
// over, who must act, how much time is left, and what one player may know.
// These are the pure functions of game-session about it, in their own file
// because of its size.
import { isMatchOver, matchSeenBy } from "../match/match.ts";
import { copyOf } from "../shared/copy.ts";
import { Hidden } from "../shared/hidden.ts";
import { VALID, invalid } from "../shared/verdict.ts";
import { currentTimeLimit, positionsToAct } from "../turn/turn.ts";
import { visibleSeatStates } from "./seats.ts";
import type { Partition } from "../item/item-collection.ts";
import type { PlayerView } from "../match/match.ts";
import type { Check } from "../shared/verdict.ts";
import type { GameSession } from "./game-session.ts";
import type { SeatView } from "./seats.ts";

export type SessionView = {
  /** What this player may know of the match. */
  readonly player: PlayerView;
  /**
   * Who must act now, or when a paused game goes on. Empty when the game is
   * over.
   */
  readonly positionsToAct: readonly number[];
  /** When their time ends. Null with no time limit, or while the game is paused. */
  readonly timeEndsAt: number | null;
  readonly isPaused: boolean;
  /** Only while the game is paused, and only with a time limit. Null otherwise. */
  readonly remainingTime: number | null;
  readonly isGameOver: boolean;
  /** Who plays each position now, in order: so also which ones are bots. */
  readonly seatStates: readonly SeatView[];
  /** Every set, when the game is over and the settings show them. */
  readonly partition: Partition | typeof Hidden;
};

/**
 * As soon as somebody wins, or after the last main turn of a game with a
 * limit. The main turn being played always finishes first, since only
 * finished ones are counted.
 *
 * @example
 * isGameOver(session); // false while nobody has won and turns are left
 */
export function isGameOver(session: GameSession): boolean {
  const { match, settings } = session;
  if (isMatchOver(match)) {
    return true;
  }
  const limit = settings.mainTurnLimit;
  return limit !== null && match.playedTurns.length >= limit;
}

/**
 * Who must act now.
 *
 * @example
 * positionsToActIn(session); // [1] at the start of a whole match
 *
 * @returns Empty when the game is over.
 */
export function positionsToActIn(session: GameSession): readonly number[] {
  // A game with a limit can be over before its match is.
  if (isGameOver(session)) {
    return [];
  }
  return positionsToAct(session.settings.turnType, session.match);
}

/**
 * The full time of whoever must act now.
 *
 * @example
 * timeLimitNow(session); // 30
 *
 * @returns Null with no time limit, or when the game is over.
 */
export function timeLimitNow(session: GameSession): number | null {
  if (isGameOver(session)) {
    return null;
  }
  return currentTimeLimit(session.match, session.settings.timeLimits);
}

/**
 * @example
 * timeEndsAt(session); // 130
 *
 * @returns Null when no time is running.
 */
export function timeEndsAt(session: GameSession): number | null {
  const { isPaused, remainingTime, actingSince } = session;
  if (isPaused || remainingTime === null || actingSince === null) {
    return null;
  }
  return actingSince + remainingTime;
}

/**
 * Of whoever must act now, or null. Never more than before, also when the
 * clock of the client went back (D131).
 *
 * @example
 * remainingTimeAt(session, 110); // 20
 */
export function remainingTimeAt(
  session: GameSession,
  now: number,
): number | null {
  const endsAt = timeEndsAt(session);
  const { remainingTime } = session;
  if (endsAt === null || remainingTime === null) {
    return remainingTime;
  }
  return Math.min(endsAt - now, remainingTime);
}

/**
 * Of a session that comes back: more than 0, and not more than the limit. A
 * snapshot comes from outside, so it can also be something else than a number.
 *
 * @example
 * validateRemainingTime(session).status; // "Valid"
 */
export function validateRemainingTime(session: GameSession): Check {
  const limit = timeLimitNow(session);
  const { remainingTime } = session;
  const fits =
    limit === null
      ? remainingTime === null
      : typeof remainingTime === "number" &&
        remainingTime > 0 &&
        remainingTime <= limit;
  return fits
    ? VALID
    : invalid("the remaining time does not fit the time limit");
}

/**
 * What the player at this position may know now.
 *
 * @example
 * sessionSeenBy(session, 1).positionsToAct; // [1]
 *
 * @returns Only copies.
 */
export function sessionSeenBy(
  session: GameSession,
  position: number,
): SessionView {
  const isOver = isGameOver(session);
  const showsSets = isOver && session.settings.showSetsAtEnd;
  return {
    player: matchSeenBy(session.match, session.partition, position),
    positionsToAct: [...positionsToActIn(session)],
    timeEndsAt: timeEndsAt(session),
    isPaused: session.isPaused,
    remainingTime: session.isPaused ? session.remainingTime : null,
    isGameOver: isOver,
    seatStates: visibleSeatStates(session.seats),
    partition: showsSets ? copyOf(session.partition) : Hidden,
  };
}
