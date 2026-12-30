// Spec: prototype/deliverable5/interaction3/game/game-session
// Plays one game for a client (D86): starts it from the settings, keeps its
// state, applies the moves and the time limits, plays for the bots and for the
// players who are away (D152), pauses it, saves it and brings it back, and gives each player only their own
// view. It is the imperative shell around the pure rules, and the only part of
// the Engine that keeps state. It names no action and no turn type: both come
// from the settings, so a new one needs no change here.
// Nothing random comes from outside after the seed: the match keeps the random
// state, so a copy of a session goes on exactly like the original (D111, D112).
import { InvalidMove } from "../action/action.ts";
import { botMove } from "../bot/bot.ts";
import { setSizesOf, validateGameSettings } from "./game-settings.ts";
import {
  SeatState,
  drawSeats,
  seatAt,
  seatOfPlayer,
  seatStateReason,
  seatsWithState,
  visibleSeatStates,
} from "./seats.ts";
import {
  matchWithKinds,
  settingsWithKinds,
  snapshotOf,
  validateSnapshot,
} from "./snapshot.ts";
import { distributeItems } from "../item/item-distribution.ts";
import {
  isMatchOver,
  matchSeenBy,
  playerAt,
  startMatch,
} from "../match/match.ts";
import { firstRandomState, validateSeed } from "../randomness/randomness.ts";
import { copyOf } from "../shared/copy.ts";
import { Hidden } from "../shared/hidden.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import {
  currentTimeLimit,
  playForAway,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "../turn/turn.ts";
import type { Partition } from "../item/item-collection.ts";
import type { MatchState, PlayerView } from "../match/match.ts";
import type { RandomState } from "../randomness/randomness.ts";
import type { Check, Invalid } from "../shared/verdict.ts";
import type { GameSettings, Registry } from "./game-settings.ts";
import type { Seat, SeatStateName, SeatView } from "./seats.ts";
import type { Snapshot } from "./snapshot.ts";

export type GameSession = {
  /** Its own copy. */
  readonly settings: GameSettings;
  readonly partition: Partition;
  /**
   * The latest state of the match. The random state is in it, and so the seed
   * too: the session has no other field for it (D115, D126).
   */
  match: MatchState;
  /** One for each position. A seat call replaces them. */
  seats: readonly Seat[];
  /** The match does not say it: no rule has to know about a pause. */
  isPaused: boolean;
  /**
   * How much time whoever must act now had at actingSince (D131). Null with no
   * time limit, or when the game is over.
   */
  remainingTime: number | null;
  /**
   * When that time started to count, or started again after a pause. Not used
   * while the game is paused, and null until a game that came back is resumed.
   */
  actingSince: number | null;
};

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
  playAutomatically(session, now);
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
  const { mainActions, timeLimits } = ownSettings;
  const match = startMatch(sizes.playerCount, mainActions, seats.randomState);
  return {
    settings: ownSettings,
    partition: items.chosen,
    match,
    seats: seats.chosen,
    isPaused: false,
    remainingTime: currentTimeLimit(match, timeLimits),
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
  playAutomatically(session, now);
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
 * Applies a time limit that has ended, for no player, so a client can use its
 * own timer (D133). A late call is fine.
 *
 * @example
 * tick(session, now); // true: ask for the views again
 *
 * @returns True when the session changed.
 */
export function tick(session: GameSession, now: number): boolean {
  return applyTime(session, now);
}

/**
 * Stops the time of whoever must act now, and keeps how much was left (D129).
 * A time that has already ended is applied first. While the game is paused no
 * move is accepted, no time limit ends and no bot plays.
 *
 * @example
 * pause(session, now).status; // "Valid"
 *
 * @returns Invalid with a reason when the game is over or already paused.
 */
export function pause(session: GameSession, now: number): Check {
  applyTime(session, now);
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  if (session.isPaused) {
    return invalid("this game is already paused");
  }
  stopTime(session, now);
  return VALID;
}

/**
 * Goes on from the remaining time, never from the full time limit: a pause
 * gives nobody more time (D129).
 *
 * @example
 * resume(session, now).status; // "Valid"
 *
 * @returns Invalid with a reason when the game is over or not paused, or when
 *   every player is away: it would pause again at once.
 */
export function resume(session: GameSession, now: number): Check {
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  if (!session.isPaused) {
    return invalid("this game is not paused");
  }
  if (isEveryoneAway(session)) {
    return invalid("every player is away");
  }
  session.isPaused = false;
  session.actingSince = now;
  playAutomatically(session, now);
  return VALID;
}

/**
 * This player does not play now, for any reason. Their main turns are lost at
 * once, and the Engine responds for them (D143). When everyone is away, the
 * game pauses (D145). A move or a view does not bring them back.
 *
 * @example
 * markAway(session, "a", now).status; // "Valid"
 *
 * @returns Invalid with a reason when their seat is not Present.
 */
export function markAway(
  session: GameSession,
  playerId: string,
  now: number,
): Check {
  return changeSeat(session, playerId, seatChanges.markAway, now);
}

/**
 * This player is back. It does not resume a paused game (D147), and a lost
 * turn does not come back.
 *
 * @example
 * markPresent(session, "a", now).status; // "Valid"
 *
 * @returns Invalid with a reason when their seat is not Away.
 */
export function markPresent(
  session: GameSession,
  playerId: string,
  now: number,
): Check {
  return changeSeat(session, playerId, seatChanges.markPresent, now);
}

/**
 * A bot plays for this player, with real main turns, until they take their
 * seat back (D144). It can win or be eliminated, and so do they.
 *
 * @example
 * replaceWithBot(session, "a", now).status; // "Valid"
 *
 * @returns Invalid with a reason when a bot already plays their seat.
 */
export function replaceWithBot(
  session: GameSession,
  playerId: string,
  now: number,
): Check {
  return changeSeat(session, playerId, seatChanges.replaceWithBot, now);
}

/**
 * This player takes their seat back from a bot, and is present. What the bot
 * did stays.
 *
 * @example
 * reclaimSeat(session, "a", now).status; // "Valid"
 *
 * @returns Invalid with a reason when no bot plays their seat.
 */
export function reclaimSeat(
  session: GameSession,
  playerId: string,
  now: number,
): Check {
  return changeSeat(session, playerId, seatChanges.reclaimSeat, now);
}

/** From which states a seat call is accepted, and the state after it. */
type SeatChange = {
  readonly from: readonly SeatStateName[];
  readonly to: SeatStateName;
};

const { Present, Away, Bot } = SeatState;
const seatChanges = {
  markAway: { from: [Present], to: Away },
  markPresent: { from: [Away], to: Present },
  replaceWithBot: { from: [Present, Away], to: Bot },
  reclaimSeat: { from: [Bot], to: Present },
} as const satisfies Readonly<Record<string, SeatChange>>;

/**
 * Like a move, it first applies a time limit that has ended. During a pause
 * only the state changes: what must be played for the seat waits until resume
 * (D149).
 */
function changeSeat(
  session: GameSession,
  playerId: string,
  { from, to }: SeatChange,
  now: number,
): Check {
  const seat = seatOfPlayer(session.seats, playerId);
  if (seat === undefined) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now);
  const verdict = validateSeatChange(session, seat, from);
  if (isInvalid(verdict)) {
    return verdict;
  }
  session.seats = seatsWithState(session.seats, seat.position, to);
  playAutomatically(session, now);
  return VALID;
}

function validateSeatChange(
  session: GameSession,
  seat: Seat,
  from: readonly SeatStateName[],
): Check {
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  // Their seat does not change the game any more.
  if (isEliminated(session.match, seat.position)) {
    return invalid("this player is eliminated");
  }
  return from.includes(seat.state)
    ? VALID
    : invalid(seatStateReason(seat.state));
}

/** The game is paused from here. A time limit that ended was applied before. */
function stopTime(session: GameSession, now: number): void {
  session.remainingTime = remainingTimeAt(session, now);
  session.isPaused = true;
}

/**
 * The whole session as plain data, which the client can write down. The
 * session goes on. A time that has already ended is applied first.
 *
 * @example
 * JSON.stringify(exportSession(session, now));
 *
 * @returns As secret as the session: never for a player (D139).
 */
export function exportSession(session: GameSession, now: number): Snapshot {
  applyTime(session, now);
  return snapshotOf(session, remainingTimeAt(session, now));
}

/**
 * A new session from a saved game. An unfinished game comes back paused, so
 * the client calls resume when everybody is ready (D137). A finished one comes
 * back finished.
 *
 * @example
 * restoreSession(JSON.parse(savedText), engineRegistry());
 *
 * @param snapshot Not changed, and nothing of it is shared.
 * @param registry What each name in the snapshot means.
 * @returns Invalid with a reason: there is no session.
 */
export function restoreSession(
  snapshot: Snapshot,
  registry: Registry,
): GameSession | Invalid {
  const verdict = validateSnapshot(snapshot, registry);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const session = sessionFrom(copyOf(snapshot), registry);
  const timeVerdict = validateRemainingTime(session);
  return isInvalid(timeVerdict) ? timeVerdict : session;
}

function sessionFrom(ownSnapshot: Snapshot, registry: Registry): GameSession {
  const { settings, partition, match, seats, remainingTime } = ownSnapshot;
  const session: GameSession = {
    settings: settingsWithKinds(settings, registry),
    partition,
    match: matchWithKinds(match, registry),
    seats,
    isPaused: true,
    remainingTime,
    actingSince: null,
  };
  // In a finished game there is nothing to resume.
  return { ...session, isPaused: !isGameOver(session) };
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
  return seatOfPlayer(session.seats, playerId)?.position ?? null;
}

/**
 * The only place where the match is replaced. Only stopTime, resume and
 * changeSeat change the session too.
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
  session.remainingTime = timeLimitNow(session);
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
  const verdict = validateMoment(session);
  if (isInvalid(verdict)) {
    return verdict;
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

/** Whether any move can be accepted now, whatever it is. */
function validateMoment(session: GameSession): Check {
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  return session.isPaused ? invalid("this game is paused") : VALID;
}

/**
 * Does nothing while the time is still running. Otherwise the rules say what
 * happens, and the next player gets their full time from now.
 *
 * @returns True when a time limit had ended.
 */
function applyTime(session: GameSession, now: number): boolean {
  const endsAt = timeEndsAt(session);
  if (endsAt === null || now < endsAt) {
    return false;
  }
  const { settings, match, partition } = session;
  const nextMatch = runOutOfTime(settings.turnType, match, partition);
  replaceMatch(session, nextMatch, now);
  playAutomatically(session, now);
  return true;
}

/**
 * Everything that nobody sends (D152): the turns of the players who are away,
 * and the moves of the bots, until a present player must act, the game pauses
 * or it is over. If no player of the client is left, the bots finish the match
 * here. It ends: without a limit of main turns, a bot gives an ending action
 * sooner or later.
 */
function playAutomatically(session: GameSession, now: number): void {
  while (!isGameOver(session) && !session.isPaused) {
    // Before anything is played, so the last one to go away does not lose
    // their turn (D146).
    if (isEveryoneAway(session)) {
      stopTime(session, now);
      return;
    }
    const seat = seatToPlayFor(session);
    if (seat === undefined) {
      return;
    }
    replaceMatch(session, matchAfterSeat(session, seat), now);
  }
}

/**
 * Every player of the client who is still in the match. False when none is
 * left, so that the bots can finish (D145).
 */
function isEveryoneAway({ seats, match }: GameSession): boolean {
  const states = seats
    .filter(({ state }) => state !== Bot)
    .filter(({ position }) => !isEliminated(match, position))
    .map(({ state }) => state);
  return states.length > 0 && states.every((state) => state === Away);
}

function isEliminated(match: MatchState, position: number): boolean {
  return playerAt(match, position).status === PlayerStatus.Eliminated;
}

/** @returns The first one that must act and whose player does not play it. */
function seatToPlayFor(session: GameSession): Seat | undefined {
  return positionsToActIn(session)
    .map((position) => seatAt(session.seats, position))
    .find((seat) => seat?.state !== Present);
}

/** @param seat Of a player who is away, or of a bot. */
function matchAfterSeat(session: GameSession, seat: Seat): MatchState {
  const { settings, match, partition } = session;
  return seat.state === Away
    ? playForAway(settings.turnType, match, partition)
    : playForBot(session, seat.position);
}

/**
 * The next match, after the move of the bot. A random move that the action does
 * not accept is a mistake in that action, and is not caught. The next random
 * state goes in the match before the move is submitted.
 */
function playForBot(session: GameSession, position: number): MatchState {
  const { settings, match, partition } = session;
  const move = botMove(match, partition);
  const afterChoice = { ...match, randomState: move.randomState };
  return submitMove(
    settings.turnType,
    afterChoice,
    partition,
    position,
    move.chosen,
  );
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

/** @returns Null with no time limit, or when the game is over. */
function timeLimitNow(session: GameSession): number | null {
  if (isGameOver(session)) {
    return null;
  }
  return currentTimeLimit(session.match, session.settings.timeLimits);
}

/** @returns Null when no time is running. */
function timeEndsAt(session: GameSession): number | null {
  const { isPaused, remainingTime, actingSince } = session;
  if (isPaused || remainingTime === null || actingSince === null) {
    return null;
  }
  return actingSince + remainingTime;
}

/**
 * Of whoever must act now, or null. Never more than before, also when the
 * clock of the client went back (D131).
 */
function remainingTimeAt(session: GameSession, now: number): number | null {
  const endsAt = timeEndsAt(session);
  const { remainingTime } = session;
  if (endsAt === null || remainingTime === null) {
    return remainingTime;
  }
  return Math.min(endsAt - now, remainingTime);
}

/** Of a session that comes back: more than 0, and not more than the limit. */
function validateRemainingTime(session: GameSession): Check {
  const limit = timeLimitNow(session);
  const { remainingTime } = session;
  const fits =
    limit === null || remainingTime === null
      ? limit === remainingTime
      : remainingTime > 0 && remainingTime <= limit;
  return fits
    ? VALID
    : invalid("the remaining time does not fit the time limit");
}

/** @returns Only copies. */
function sessionSeenBy(session: GameSession, position: number): SessionView {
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
