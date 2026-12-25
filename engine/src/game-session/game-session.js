// Spec: prototype/deliverable4/interaction3/game-session
// Plays one game for a client (D86): starts it from the settings, keeps its
// state, applies the moves and the time limits, and gives each player only
// their own view. It is the imperative shell around the pure rules, and the
// only part of the Engine that keeps state. It names no action and no turn
// type: both come from the settings, so a new one needs no change here.
import { InvalidMove } from "../action/action.js";
import {
  IsolatedRole,
  setSizesOf,
  validateGameSettings,
} from "../game-settings/game-settings.js";
import { distributeItems } from "../item-distribution/item-distribution.js";
import {
  availableMainActions,
  drawPositions,
  isMatchOver,
  matchSeenBy,
  startMatch,
} from "../match/match.js";
import { copyOf } from "../shared/copy.js";
import { Hidden } from "../shared/hidden.js";
import { invalid, isInvalid } from "../shared/verdict.js";
import { randomChainedMove } from "../turn/sub-turn.js";
import {
  currentTimeLimit,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "../turn/turn.js";

/** @typedef {import("../game-settings/game-settings.js").GameSettings} GameSettings */
/** @typedef {import("../match/match.js").Match} Match */
/** @typedef {import("../match/match.js").PlayerView} PlayerView */
/** @typedef {import("../shared/item-collection.js").Partition} Partition */
/** @typedef {import("../shared/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../shared/verdict.js").Invalid} Invalid */
/** @typedef {import("../turn/main-turn.js").ChosenAction} ChosenAction */
/**
 * @typedef {object} Seat
 * @property {string} playerId
 * @property {number} position
 */
/**
 * @typedef {object} GameSession
 * @property {GameSettings} settings Its own copy.
 * @property {Partition} partition
 * @property {Match} match
 * @property {Seat[]} seats One for each player of the client. A position of
 *   the Engine has none.
 * @property {number} actingSince When the time of whoever must act started.
 */
/**
 * @typedef {object} SessionView
 * @property {PlayerView} player What this player may know of the match.
 * @property {number[]} positionsToAct Who must act now. Empty when the game is over.
 * @property {number | null} timeEndsAt When their time ends, or null.
 * @property {boolean} isGameOver
 * @property {Partition | "Hidden"} partition Every set, only when an isolated
 *   game is over (D95).
 */

/**
 * Starts a game: the items are distributed, and each player gets a position.
 * In an isolated game the Engine plays its positions at once.
 *
 * @example
 * startGameSession(completeGame(["a", "b"]), Date.now(), randomInteger);
 *
 * @param {GameSettings} settings A later change of them does nothing.
 * @param {number} now In the unit of the time limits.
 * @param {RandomInteger} randomInteger
 * @returns {GameSession | Invalid} Invalid with a reason: there is no session.
 */
export function startGameSession(settings, now, randomInteger) {
  const verdict = validateGameSettings(settings);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const ownSettings = copyOf(settings);
  const sizes = setSizesOf(ownSettings);
  const session = {
    settings: ownSettings,
    partition: distributeItems(sizes, randomInteger),
    match: startMatch(sizes.playerCount, ownSettings.mainActions),
    seats: drawSeats(ownSettings, randomInteger),
    actingSince: now,
  };
  playForEngine(session, now, randomInteger);
  return session;
}

/**
 * The move of one player. An invalid one changes nothing (D93).
 *
 * @example
 * sendMove(session, "a", chosenAction, now, randomInteger).positionsToAct;
 *
 * @param {GameSession} session Replaced inside when the move is valid.
 * @param {string} playerId
 * @param {unknown} move A ChosenAction for a main action, or a chained move.
 * @param {number} now
 * @param {RandomInteger} randomInteger
 * @returns {SessionView | Invalid} The new view of this player, or the reason.
 * @throws {Error} Any error that is not an InvalidMove: a mistake in the code
 *   of an action is never hidden.
 */
export function sendMove(session, playerId, move, now, randomInteger) {
  const position = positionOfPlayer(session, playerId);
  if (position === null) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now, randomInteger);
  if (isGameOver(session)) {
    return invalid("this game is over");
  }
  const nextMatch = tryMove(session, position, copyOf(move), randomInteger);
  if (isInvalid(nextMatch)) {
    return nextMatch;
  }
  replaceMatch(session, nextMatch, now);
  playForEngine(session, now, randomInteger);
  return sessionSeenBy(session, position);
}

/**
 * What one player may know now. A time limit that has ended is applied first,
 * so asking for a view can change the match (D91).
 *
 * @example
 * viewFor(session, "a", now, randomInteger).positionsToAct; // [1]
 *
 * @param {GameSession} session
 * @param {string} playerId
 * @param {number} now
 * @param {RandomInteger} randomInteger
 * @returns {SessionView | Invalid}
 */
export function viewFor(session, playerId, now, randomInteger) {
  const position = positionOfPlayer(session, playerId);
  if (position === null) {
    return invalid("this player is not in the game");
  }
  applyTime(session, now, randomInteger);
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
 * @param {Match} match One that a rule returned.
 * @param {number} now The time of whoever must act next starts.
 */
function replaceMatch(session, match, now) {
  session.match = match;
  session.actingSince = now;
}

/**
 * The match after this move, or the reason why it is refused. The session is
 * not changed here.
 *
 * @param {GameSession} session
 * @param {number} position
 * @param {unknown} move
 * @param {RandomInteger} randomInteger
 * @returns {Match | Invalid}
 */
function tryMove(session, position, move, randomInteger) {
  const { settings, match, partition } = session;
  try {
    return submitMove(
      settings.turnType,
      match,
      partition,
      position,
      move,
      randomInteger,
    );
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
 * @param {RandomInteger} randomInteger
 */
function applyTime(session, now, randomInteger) {
  const endsAt = timeEndsAt(session);
  if (endsAt === null || now < endsAt) {
    return;
  }
  const { settings, match, partition } = session;
  const nextMatch = runOutOfTime(
    settings.turnType,
    match,
    partition,
    randomInteger,
  );
  replaceMatch(session, nextMatch, now);
  playForEngine(session, now, randomInteger);
}

/**
 * The Engine acts at random, at once, for every position with no seat. It
 * does nothing in a whole match. It always ends: an isolated game has one
 * main turn, and in its sub turn each position acts at most once.
 *
 * @param {GameSession} session
 * @param {number} now
 * @param {RandomInteger} randomInteger
 */
function playForEngine(session, now, randomInteger) {
  let position = enginePositionToAct(session);
  while (position !== undefined) {
    const { settings, match, partition } = session;
    const move = randomMove(match, partition, randomInteger);
    const nextMatch = submitMove(
      settings.turnType,
      match,
      partition,
      position,
      move,
      randomInteger,
    );
    replaceMatch(session, nextMatch, now);
    position = enginePositionToAct(session);
  }
}

/**
 * @param {GameSession} session
 * @returns {number | undefined} The first position the Engine must act for.
 */
function enginePositionToAct(session) {
  const seated = session.seats.map((seat) => seat.position);
  return positionsToActIn(session).find(
    (position) => !seated.includes(position),
  );
}

/**
 * In an isolated game the positions follow the role of the client (D69):
 * position 1 goes first, and position 2 is the first who must respond.
 *
 * @param {GameSettings} settings
 * @param {RandomInteger} randomInteger
 * @returns {Seat[]}
 */
function drawSeats(settings, randomInteger) {
  const { playerIds, isolatedRole } = settings;
  if (isolatedRole !== null) {
    return [
      {
        playerId: playerIds[0],
        position: isolatedRole === IsolatedRole.Main ? 1 : 2,
      },
    ];
  }
  const positions = drawPositions(playerIds.length, randomInteger);
  return playerIds.map((playerId, index) => ({
    playerId,
    position: positions[index],
  }));
}

/**
 * An isolated game is over after one main turn, with or without a winner.
 *
 * @param {GameSession} session
 * @returns {boolean}
 */
function isGameOver(session) {
  const { match, settings } = session;
  if (isMatchOver(match)) {
    return true;
  }
  return settings.isolatedRole !== null && match.playedTurns.length > 0;
}

/**
 * @param {GameSession} session
 * @returns {number[]} Who must act now.
 */
function positionsToActIn(session) {
  // An isolated game can be over before its match is.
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
 * A move for whoever must act now, when the Engine plays them. An action
 * whose random move it does not accept has a mistake, which is not caught.
 *
 * @param {Match} match
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {ChosenAction | unknown}
 */
function randomMove(match, partition, randomInteger) {
  if (match.subTurn !== null) {
    return randomChainedMove(match.subTurn, partition, randomInteger);
  }
  const available = availableMainActions(match);
  const kind = available[randomInteger(0, available.length - 1)];
  return { kind, move: kind.randomMainMove(partition, randomInteger) };
}

/**
 * @param {GameSession} session
 * @param {number} position
 * @returns {SessionView} Only copies.
 */
function sessionSeenBy(session, position) {
  const isOver = isGameOver(session);
  const showsSets = isOver && session.settings.isolatedRole !== null;
  return {
    player: matchSeenBy(session.match, session.partition, position),
    positionsToAct: [...positionsToActIn(session)],
    timeEndsAt: timeEndsAt(session),
    isGameOver: isOver,
    partition: showsSets ? copyOf(session.partition) : Hidden,
  };
}
