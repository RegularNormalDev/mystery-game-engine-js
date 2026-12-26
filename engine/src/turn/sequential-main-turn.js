// Spec: prototype/deliverable4/interaction4/turn/sequential-main-turn
// SequentialMainTurn, "I go, you go": one player must act, their move is
// resolved at once, and then the next player in turn order who is still in the
// match must act. It follows the blueprint of turn, and holds no rule about
// guesses or Final Answers.
import { playerAt } from "../match/match.js";
import { PlayerStatus } from "../shared/player-status.js";
import { loseMainTurn, playMainAction } from "./main-turn.js";

/** @typedef {import("../match/match.js").Match} Match */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {import("../randomness/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("./main-turn.js").ChosenAction} ChosenAction */

/**
 * "I go, you go". In this turn type no move ever waits, so its last two
 * functions do not use the partition or the random numbers they receive.
 *
 * @type {import("./turn.js").TurnType}
 */
export const SequentialMainTurn = Object.freeze({
  positionsToAct: positionsToActInSequentialMainTurn,
  playMove: playMoveInSequentialMainTurn,
  playOutOfTime: playOutOfTimeInSequentialMainTurn,
  nextTurn: nextTurnInSequentialMainTurn,
});

/**
 * Only the player at the current position must act.
 *
 * @example
 * positionsToActInSequentialMainTurn(startMatch(3, mainActions)); // [1]
 *
 * @param {Match} match
 * @returns {number[]}
 */
export function positionsToActInSequentialMainTurn(match) {
  return [match.currentPosition];
}

/**
 * The move is resolved at once. If the others must respond, the next player
 * in turn order is first.
 *
 * @example
 * playMoveInSequentialMainTurn(match, partition, 1, chosen, randomInteger);
 *
 * @param {Match} match Not changed.
 * @param {Partition} partition
 * @param {number} position The current one: submitMove checked it.
 * @param {ChosenAction} chosen
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 */
export function playMoveInSequentialMainTurn(
  match,
  partition,
  position,
  chosen,
  randomInteger,
) {
  const positions = positionsAfter(position, match.players.length);
  return playMainAction(match, partition, chosen, positions, randomInteger);
}

/**
 * The player loses that turn, and nothing else happens to them.
 *
 * @example
 * playOutOfTimeInSequentialMainTurn(match).playedTurns.at(-1).outcome; // "OutOfTime"
 *
 * @param {Match} match Not changed.
 * @returns {Match} A new match.
 */
export function playOutOfTimeInSequentialMainTurn(match) {
  return loseMainTurn(match);
}

/**
 * The main turn of the next player in turn order who is still in the match.
 *
 * @example
 * nextTurnInSequentialMainTurn(match).currentPosition; // 2 after position 1
 *
 * @param {Match} match Not changed.
 * @returns {Match} A new match.
 */
export function nextTurnInSequentialMainTurn(match) {
  return advanceTurn(match);
}

/**
 * Moves the turn to the next active player, going around (D5).
 *
 * @example
 * advanceTurn(startMatch(3, mainActions)).currentPosition; // 2
 *
 * @param {Match} match Not changed. It is not over.
 * @returns {Match} A new match.
 */
export function advanceTurn(match) {
  // Always found: a match that is not over has at least 2 active players.
  const currentPosition = positionsAfter(
    match.currentPosition,
    match.players.length,
  ).find(
    (position) => playerAt(match, position).status === PlayerStatus.Active,
  );
  return { ...match, currentPosition };
}

/**
 * Every position, starting after this one and going around once. It ends with
 * this one: requiredActions leaves that player out of who must respond.
 *
 * @example
 * positionsAfter(2, 3); // [3, 1, 2]
 *
 * @param {number} position From 1 to the player count.
 * @param {number} playerCount At least 2.
 * @returns {number[]}
 * @throws {Error} With fewer than 2 players or a position outside them.
 */
export function positionsAfter(position, playerCount) {
  assertPositionOfPlayer(position, playerCount);
  return Array.from(
    { length: playerCount },
    (_, index) => ((position + index) % playerCount) + 1,
  );
}

/**
 * @param {number} position
 * @param {number} playerCount
 */
function assertPositionOfPlayer(position, playerCount) {
  if (playerCount < 2) {
    throw new Error(
      `at least 2 players are needed: expected a count of 2 or more, got ${playerCount}`,
    );
  }
  if (position < 1 || position > playerCount) {
    throw new Error(
      `the position must be in the round: expected 1 to ${playerCount}, got ${position}`,
    );
  }
}
