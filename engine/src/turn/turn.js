// Spec: prototype/deliverable4/interaction4/turn/turn
// What every turn has in common: who must act now, what happens with a move,
// what happens when the time runs out, and what comes next. A turn type gives
// the answers for the main turns (D66); the sub turn is the same in all of
// them, so this file runs it. Whoever keeps a match only uses positionsToAct,
// submitMove, runOutOfTime and currentTimeLimit.
import { InvalidMove } from "../action/action.js";
import { isMatchOver } from "../match/match.js";
import { playSubTurnMove } from "./main-turn.js";
import { currentActor, randomChainedMove } from "./sub-turn.js";

/** @typedef {import("../match/match.js").Match} Match */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {import("../randomness/randomness.js").RandomInteger} RandomInteger */
/**
 * Four functions about the main turns. Each turn type gives its own.
 *
 * @typedef {object} TurnType
 * @property {(match: Match) => number[]} positionsToAct Who must act now.
 * @property {(match: Match, partition: Partition, position: number, move: unknown, randomInteger: RandomInteger) => Match} playMove
 *   The new match, after this move.
 * @property {(match: Match, partition: Partition, randomInteger: RandomInteger) => Match} playOutOfTime
 *   The new match, after the time ran out for whoever must act.
 * @property {(match: Match, partition: Partition, randomInteger: RandomInteger) => Match} nextTurn
 *   The new match, with whoever must act next. The same match while the main
 *   turn waits for someone.
 */
/**
 * Optional limits, in whatever unit the keeper of the match measures. The
 * rules have no clock (D71).
 *
 * @typedef {object} TimeLimits
 * @property {number | null} mainTurn Null: no time limit.
 * @property {number | null} response Null: no time limit.
 */

/** A move from a player who does not have to act now. It changes nothing. */
export class InvalidActor extends InvalidMove {
  /**
   * @example
   * new InvalidActor("this player does not have to act now", 4, [1]);
   *
   * @param {string} reason
   * @param {number} position
   * @param {number[]} positions Who must act now.
   */
  constructor(reason, position, positions) {
    super(
      reason,
      `${reason}: expected one of ${JSON.stringify(positions)}, got position ${position}`,
    );
    this.name = "InvalidActor";
  }
}

/**
 * Who must act now, always as a list (D68). While a sub turn is open only its
 * current actor must act: the main turn waits, whatever its type is.
 *
 * @example
 * positionsToAct(SequentialMainTurn, match); // [1]
 *
 * @param {TurnType} turnType
 * @param {Match} match
 * @returns {number[]} Empty only when the match is over.
 */
export function positionsToAct(turnType, match) {
  if (isMatchOver(match)) {
    return [];
  }
  if (match.subTurn !== null) {
    return [currentActor(match.subTurn)];
  }
  return turnType.positionsToAct(match);
}

/**
 * The move of one player. The turn type plays a move of a main turn; the sub
 * turn is played here, the same for every turn type.
 *
 * @example
 * match = submitMove(SequentialMainTurn, match, partition, 1, chosen, randomInteger);
 *
 * @param {TurnType} turnType
 * @param {Match} match Not changed.
 * @param {Partition} partition
 * @param {number} position Who submits the move.
 * @param {unknown} move
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 * @throws {InvalidActor} When this player does not have to act now.
 * @throws {Error} The error of the move's own module for a move it does not
 *   allow. Then there is no new match, and the player is still on the list.
 */
export function submitMove(
  turnType,
  match,
  partition,
  position,
  move,
  randomInteger,
) {
  assertActor(turnType, match, position);
  const afterMove =
    match.subTurn === null
      ? turnType.playMove(match, partition, position, move, randomInteger)
      : playSubTurnMove(match, partition, move, randomInteger);
  return continueMatch(turnType, afterMove, partition, randomInteger);
}

/**
 * The time of whoever must act ran out. In a main turn the turn type decides;
 * in a sub turn the engine submits a random allowed move for the player (D73).
 *
 * @example
 * match = runOutOfTime(SequentialMainTurn, match, partition, randomInteger);
 *
 * @param {TurnType} turnType
 * @param {Match} match Not changed. Somebody must act in it.
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 * @throws {Error} When nobody must act, so no time was running.
 */
export function runOutOfTime(turnType, match, partition, randomInteger) {
  assertSomebodyMustAct(turnType, match);
  if (match.subTurn === null) {
    const afterTime = turnType.playOutOfTime(match, partition, randomInteger);
    return continueMatch(turnType, afterTime, partition, randomInteger);
  }
  const move = randomChainedMove(match.subTurn, partition, randomInteger);
  const afterTime = playSubTurnMove(match, partition, move, randomInteger);
  return continueMatch(turnType, afterTime, partition, randomInteger);
}

/**
 * The time limits of a match. A response has the limit of the main turn,
 * unless it has its own.
 *
 * @example
 * createTimeLimits(30); // { mainTurn: 30, response: 30 }
 *
 * @param {number | null} [mainTurn] Null or left out: no time limit.
 * @param {number | null} [response] Left out: the limit of the main turn.
 * @returns {TimeLimits}
 */
export function createTimeLimits(mainTurn = null, response = mainTurn) {
  return { mainTurn, response };
}

/**
 * The limit of whoever must act now: of a response while a sub turn is open,
 * because the time of the main action has stopped.
 *
 * @example
 * currentTimeLimit(match, createTimeLimits(30, 10)); // 30 with no sub turn
 *
 * @param {Match} match
 * @param {TimeLimits} timeLimits
 * @returns {number | null} Null: no time limit.
 */
export function currentTimeLimit(match, timeLimits) {
  if (match.subTurn === null) {
    return timeLimits.mainTurn;
  }
  return timeLimits.response;
}

/**
 * After a move, or after the time ran out: nobody is next when the match is
 * over, and the main turn waits while a sub turn is open.
 *
 * @param {TurnType} turnType
 * @param {Match} match
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {Match}
 */
function continueMatch(turnType, match, partition, randomInteger) {
  if (isMatchOver(match) || match.subTurn !== null) {
    return match;
  }
  return turnType.nextTurn(match, partition, randomInteger);
}

/**
 * @param {TurnType} turnType
 * @param {Match} match
 */
function assertSomebodyMustAct(turnType, match) {
  if (positionsToAct(turnType, match).length > 0) {
    return;
  }
  throw new Error(
    "nobody must act, so no time can run out: expected a match where somebody must act, got one that is over",
  );
}

/**
 * @param {TurnType} turnType
 * @param {Match} match
 * @param {number} position
 * @throws {InvalidActor} When this player does not have to act now.
 */
function assertActor(turnType, match, position) {
  const positions = positionsToAct(turnType, match);
  if (positions.includes(position)) {
    return;
  }
  throw new InvalidActor(
    "this player does not have to act now",
    position,
    positions,
  );
}
