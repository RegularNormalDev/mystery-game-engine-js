// Spec: prototype/deliverable4/interaction5/game/game-session
// Plays one game for a client (D86): starts it from the settings, keeps its
// state, applies the moves and the time limits, lets the bots play (D99), and
// gives each player only their own view. It is the imperative shell around the pure rules, and the
// only part of the Engine that keeps state. It names no action and no turn
// type: both come from the settings, so a new one needs no change here.
// Nothing random comes from outside after the seed: the match keeps the random
// state, so a copy of a session goes on exactly like the original (D111, D112).
import { InvalidMove } from "../action/action.js";
import { botMove } from "../bot/bot.js";
import { setSizesOf, validateGameSettings } from "./game-settings.js";
import { distributeItems } from "../item/item-distribution.js";
import {
  drawPositions,
  isMatchOver,
  matchSeenBy,
  startMatch,
} from "../match/match.js";
import { validateSeed } from "../randomness/randomness.js";
import { copyOf } from "../shared/copy.js";
import { Hidden } from "../shared/hidden.js";
import { invalid, isInvalid } from "../shared/verdict.js";
import {
  currentTimeLimit,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "../turn/turn.js";

/** @typedef {import("./game-settings.js").GameSettings} GameSettings */
/** @typedef {import("../match/match.js").MatchState} MatchState */
/** @typedef {import("../match/match.js").PlayerView} PlayerView */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {import("../randomness/randomness.js").RandomState} RandomState */
/**
 * @template T
 * @typedef {import("../randomness/randomness.js").RandomChoice<T>} RandomChoice
 */
/** @typedef {import("../shared/verdict.js").Invalid} Invalid */
/**
 * @typedef {object} Seat
 * @property {string} playerId
 * @property {number} position
 */
/**
 * @typedef {object} GameSession
 * @property {GameSettings} settings Its own copy.
 * @property {Partition} partition
 * @property {MatchState} match The latest state of the match. The random
 *   state is in it; the session does not keep the seed (D115).
 * @property {Seat[]} seats One for each player of the client. The position
 *   of a bot has none.
 * @property {number} actingSince When the time of whoever must act started.
 */
/**
 * @typedef {object} SessionView
 * @property {PlayerView} player What this player may know of the match.
 * @property {number[]} positionsToAct Who must act now. Empty when the game is over.
 * @property {number | null} timeEndsAt When their time ends, or null.
 * @property {boolean} isGameOver
 * @property {Partition | "Hidden"} partition Every set, when the game is over
 *   and the settings show them.
 */

/**
 * Starts a game from a seed: every random choice of the game follows from it
 * (D115). The items are distributed, and each player gets a position, a
 * random one or the one the client chose. If a bot must act first, it acts at
 * once. The same settings, time and seed always give the same session.
 *
 * @example
 * startGameSession(completeGame(["a", "b"]), Date.now(), secretRandomSeed);
 *
 * @param {GameSettings} settings A later change of them does nothing.
 * @param {number} now In the unit of the time limits.
 * @param {unknown} seed A whole number from 1 to 2147483646, that the client
 *   picks at random and keeps secret (D114).
 * @returns {GameSession | Invalid} Invalid with a reason: there is no session.
 */
export function startGameSession(settings, now, seed) {
  const verdict = validateGameSettings(settings);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const seedVerdict = validateSeed(seed);
  if (isInvalid(seedVerdict)) {
    return seedVerdict;
  }
  const session = newSession(copyOf(settings), now, seed);
  playForBots(session, now);
  return session;
}

/**
 * The seed is the first random state: the items, then the seats, then the
 * match, each with the random state that the one before returned.
 *
 * @param {GameSettings} ownSettings
 * @param {number} now
 * @param {RandomState} seed
 * @returns {GameSession}
 */
function newSession(ownSettings, now, seed) {
  const sizes = setSizesOf(ownSettings);
  const items = distributeItems(sizes, seed);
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
 * @param {GameSession} session Replaced inside when the move is valid.
 * @param {string} playerId
 * @param {unknown} move A ChosenAction for a main action, or a chained move.
 * @param {number} now
 * @returns {SessionView | Invalid} The new view of this player, or the reason.
 * @throws {Error} Any error that is not an InvalidMove: a mistake in the code
 *   of an action is never hidden.
 */
export function sendMove(session, playerId, move, now) {
  const position = positionOfPlayer(session, playerId);
  if (position === null) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now);
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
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
 *
 * @param {GameSession} session
 * @param {string} playerId
 * @param {number} now
 * @returns {SessionView | Invalid}
 */
export function viewFor(session, playerId, now) {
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
 * @param {GameSession} session
 * @param {string} playerId
 * @returns {number | null} Null when this player is not in the game.
 */
export function positionOfPlayer(session, playerId) {
  const seat = session.seats.find((each) => each.playerId === playerId);
  return seat === undefined ? null : seat.position;
}

/**
 * The only place where the session changes.
 *
 * @param {GameSession} session
 * @param {MatchState} match One that a rule returned.
 * @param {number} now The time of whoever must act next starts.
 */
function replaceMatch(session, match, now) {
  session.match = match;
  session.actingSince = now;
}

/**
 * The match after this move, or the reason why it is refused. The session is
 * not changed here, so an invalid move uses up no random numbers either
 * (D117): nobody can change what a bot will do by sending invalid moves.
 *
 * @param {GameSession} session
 * @param {number} position
 * @param {unknown} move
 * @returns {MatchState | Invalid}
 */
function tryMove(session, position, move) {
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
 *
 * @param {GameSession} session
 * @param {number} now
 */
function applyTime(session, now) {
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
 *
 * @param {GameSession} session
 * @param {number} now
 */
function playForBots(session, now) {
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

/**
 * @param {GameSession} session
 * @returns {number | undefined} The first position a bot must act for.
 */
function botPositionToAct(session) {
  const seated = session.seats.map((seat) => seat.position);
  return positionsToActIn(session).find(
    (position) => !seated.includes(position),
  );
}

/**
 * The chosen positions, or random ones for everybody: the positions left
 * over are for the bots. Chosen positions use up no random number.
 *
 * @param {GameSettings} settings
 * @param {RandomState} randomState
 * @returns {RandomChoice<Seat[]>}
 */
function drawSeats(settings, randomState) {
  const chosen = settings.chosenPositions;
  const positions = chosen
    ? { chosen, randomState }
    : drawPositions(setSizesOf(settings).playerCount, randomState);
  const seats = settings.playerIds.map((playerId, index) => ({
    playerId,
    position: positions.chosen[index],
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
 *
 * @param {GameSession} session
 * @returns {boolean}
 */
export function isGameOver(session) {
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
 * @param {GameSession} session
 * @returns {number[]} Empty when the game is over.
 */
export function positionsToActIn(session) {
  // A game with a limit can be over before its match is.
  if (isGameOver(session)) {
    return [];
  }
  return positionsToAct(session.settings.turnType, session.match);
}

/**
 * @param {GameSession} session
 * @returns {number | null} Null when no time is running.
 */
function timeEndsAt(session) {
  if (isGameOver(session)) {
    return null;
  }
  const limit = currentTimeLimit(session.match, session.settings.timeLimits);
  return limit === null ? null : session.actingSince + limit;
}

/**
 * @param {GameSession} session
 * @param {number} position
 * @returns {SessionView} Only copies.
 */
function sessionSeenBy(session, position) {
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
