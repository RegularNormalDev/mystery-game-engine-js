// Spec: prototype/deliverable5/interaction1/game/game-session
// Plays one game for a client (D86): starts it from the settings, keeps its
// state, applies the moves and the time limits, lets the bots play (D99), and
// gives each player only their own view. It is the imperative shell around the pure rules, and the
// only part of the Engine that keeps state. It names no action and no turn
// type: both come from the settings, so a new one needs no change here.
// Nothing random comes from outside after the seed: the match keeps the random
// state, so a copy of a session goes on exactly like the original (D111, D112).
import { InvalidMove } from "../action/action.ts";
import { botMove } from "../bot/bot.ts";
import { setSizesOf, validateGameSettings } from "./game-settings.ts";
import { distributeItems } from "../item/item-distribution.ts";
import {
  drawPositions,
  isMatchOver,
  matchSeenBy,
  startMatch,
} from "../match/match.ts";
import { firstRandomState, validateSeed } from "../randomness/randomness.ts";
import { copyOf } from "../shared/copy.ts";
import { entryAt } from "../shared/entry-at.ts";
import { Hidden } from "../shared/hidden.ts";
import { invalid, isInvalid } from "../shared/verdict.ts";
import {
  currentTimeLimit,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "../turn/turn.ts";
import type { Partition } from "../item/item-collection.ts";
import type { MatchState, PlayerView } from "../match/match.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Invalid } from "../shared/verdict.ts";
import type { GameSettings } from "./game-settings.ts";

export type Seat = {
  readonly playerId: string;
  readonly position: number;
};

export type GameSession = {
  /** Its own copy. */
  readonly settings: GameSettings;
  readonly partition: Partition;
  /**
   * The latest state of the match. The random state is in it, and so the seed
   * too: the session has no other field for it (D115, D126).
   */
  match: MatchState;
  /** One for each player of the client. The position of a bot has none. */
  readonly seats: readonly Seat[];
  /** When the time of whoever must act started. */
  actingSince: number;
};

export type SessionView = {
  /** What this player may know of the match. */
  readonly player: PlayerView;
  /** Who must act now. Empty when the game is over. */
  readonly positionsToAct: readonly number[];
  /** When their time ends, or null. */
  readonly timeEndsAt: number | null;
  readonly isGameOver: boolean;
  /** Every set, when the game is over and the settings show them. */
  readonly partition: Partition | typeof Hidden;
};

/**
 * Starts a game from a seed: every random choice of the game follows from it
 * (D115). The items are distributed, and each player gets a position, a
 * random one or the one the client chose. If a bot must act first, it acts at
 * once. The same settings, time and seed always give the same session.
 *
 * @example
 * startGameSession(completeGame(["a", "b"]), Date.now(), secretRandomSeed);
 *
 * @param settings A later change of them does nothing.
 * @param now In the unit of the time limits.
 * @param seed 64 characters, each one from 0 to 9 or from a to f. The client
 *   takes it from a secure random source and keeps it secret (D114, D124).
 * @returns Invalid with a reason: there is no session.
 */
export function startGameSession(
  settings: GameSettings,
  now: number,
  seed: string,
): GameSession | Invalid {
  const verdict = validateGameSettings(settings);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const seedVerdict = validateSeed(seed);
  if (isInvalid(seedVerdict)) {
    return seedVerdict;
  }
  const session = newSession(copyOf(settings), now, firstRandomState(seed));
  playForBots(session, now);
  return session;
}

/**
 * The items, then the seats, then the match, each with the random state that
 * the one before returned.
 */
function newSession(
  ownSettings: GameSettings,
  now: number,
  randomState: RandomState,
): GameSession {
  const sizes = setSizesOf(ownSettings);
  const items = distributeItems(sizes, randomState);
  const seats = drawSeats(ownSettings, items.randomState);
  const { playerCount } = sizes;
  return {
    settings: ownSettings,
    partition: items.chosen,
    match: startMatch(playerCount, ownSettings.mainActions, seats.randomState),
    seats: seats.chosen,
    actingSince: now,
  };
}

/**
 * The move of one player. An invalid one changes nothing (D93).
 *
 * @example
 * sendMove(session, "a", chosenAction, now).positionsToAct;
 *
 * @param session Replaced inside when the move is valid.
 * @param move A ChosenAction for a main action, or a chained move.
 * @returns The new view of this player, or the reason.
 * @throws {Error} Any error that is not an InvalidMove: a mistake in the code
 *   of an action is never hidden.
 */
export function sendMove(
  session: GameSession,
  playerId: string,
  move: unknown,
  now: number,
): SessionView | Invalid {
  const position = positionOfPlayer(session, playerId);
  if (position === null) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now);
  const nextMatch = tryMove(session, position, copyOf(move));
  if (isInvalid(nextMatch)) {
    return nextMatch;
  }
  replaceMatch(session, nextMatch, now);
  playForBots(session, now);
  return sessionSeenBy(session, position);
}

/**
 * What one player may know now. A time limit that has ended is applied first,
 * so asking for a view can change the match (D91).
 *
 * @example
 * viewFor(session, "a", now).positionsToAct; // [1]
 */
export function viewFor(
  session: GameSession,
  playerId: string,
  now: number,
): SessionView | Invalid {
  const position = positionOfPlayer(session, playerId);
  if (position === null) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now);
  return sessionSeenBy(session, position);
}

/**
 * Views show positions, never the ID of another player (D90).
 *
 * @example
 * positionOfPlayer(session, "a"); // 1
 *
 * @returns Null when this player is not in the game.
 */
export function positionOfPlayer(
  session: GameSession,
  playerId: string,
): number | null {
  const seat = session.seats.find((each) => each.playerId === playerId);
  return seat === undefined ? null : seat.position;
}

/**
 * The only place where the session changes.
 *
 * @param match One that a rule returned.
 * @param now The time of whoever must act next starts.
 */
function replaceMatch(
  session: GameSession,
  match: MatchState,
  now: number,
): void {
  session.match = match;
  session.actingSince = now;
}

/**
 * The match after this move, or the reason why it is refused. The session is
 * not changed here, so an invalid move uses up no random numbers either
 * (D117): nobody can change what a bot will do by sending invalid moves.
 */
function tryMove(
  session: GameSession,
  position: number,
  move: unknown,
): MatchState | Invalid {
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  const { settings, match, partition } = session;
  try {
    return submitMove(settings.turnType, match, partition, position, move);
  } catch (error) {
    if (error instanceof InvalidMove) {
      return invalid(error.reason);
    }
    throw error;
  }
}

/**
 * Does nothing while the time is still running. Otherwise the rules say what
 * happens, and the next player gets their full time from now.
 */
function applyTime(session: GameSession, now: number): void {
  const endsAt = timeEndsAt(session);
  if (endsAt === null || now < endsAt) {
    return;
  }
  const { settings, match, partition } = session;
  const nextMatch = runOutOfTime(settings.turnType, match, partition);
  replaceMatch(session, nextMatch, now);
  playForBots(session, now);
}

/**
 * The bots act at once, until a player of the client must act or the game is
 * over. If all the players of the client are eliminated, the bots finish the
 * match here. It ends: without a limit of main turns, a bot gives an ending
 * action sooner or later. A random move that the action does not accept is a
 * mistake in that action, and is not caught. The next random state goes in
 * the match before the move is submitted.
 */
function playForBots(session: GameSession, now: number): void {
  let position = botPositionToAct(session);
  while (position !== undefined) {
    const { settings, match, partition } = session;
    const move = botMove(match, partition);
    const afterChoice = { ...match, randomState: move.randomState };
    const nextMatch = submitMove(
      settings.turnType,
      afterChoice,
      partition,
      position,
      move.chosen,
    );
    replaceMatch(session, nextMatch, now);
    position = botPositionToAct(session);
  }
}

/** @returns The first position a bot must act for. */
function botPositionToAct(session: GameSession): number | undefined {
  const seated = session.seats.map((seat) => seat.position);
  return positionsToActIn(session).find(
    (position) => !seated.includes(position),
  );
}

/**
 * The chosen positions, or random ones for everybody: the positions left
 * over are for the bots. Chosen positions use up no random number.
 */
function drawSeats(
  settings: GameSettings,
  randomState: RandomState,
): RandomChoice<readonly Seat[]> {
  const chosen = settings.chosenPositions;
  const positions = chosen
    ? { chosen, randomState }
    : drawPositions(setSizesOf(settings).playerCount, randomState);
  const seats = settings.playerIds.map((playerId, index) => ({
    playerId,
    position: entryAt(positions.chosen, index),
  }));
  return { chosen: seats, randomState: positions.randomState };
}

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

/** @returns Null when no time is running. */
function timeEndsAt(session: GameSession): number | null {
  if (isGameOver(session)) {
    return null;
  }
  const limit = currentTimeLimit(session.match, session.settings.timeLimits);
  return limit === null ? null : session.actingSince + limit;
}

/** @returns Only copies. */
function sessionSeenBy(session: GameSession, position: number): SessionView {
  const isOver = isGameOver(session);
  const showsSets = isOver && session.settings.showSetsAtEnd;
  return {
    player: matchSeenBy(session.match, session.partition, position),
    positionsToAct: [...positionsToActIn(session)],
    timeEndsAt: timeEndsAt(session),
    isGameOver: isOver,
    partition: showsSets ? copyOf(session.partition) : Hidden,
  };
}
