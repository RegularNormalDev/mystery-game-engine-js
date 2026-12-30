// Spec: prototype/deliverable5/interaction4/turn/turn
// What every turn has in common: who must act now, what happens with a move,
// what happens when a main turn is lost, and what comes next. A turn type gives
// the answers for the main turns (D66); the sub turn is the same in all of
// them, so this file runs it. Whoever keeps a match only uses positionsToAct,
// submitMove, runOutOfTime, playForAway and currentTimeLimit. These rules do
// not know who is away: whoever keeps the match does.
import { InvalidMove } from "../action/action.ts";
import { Away, OutOfTime, isMatchOver } from "../match/match.ts";
import { playSubTurnMove } from "./main-turn.ts";
import { currentActor, randomChainedMove } from "./sub-turn.ts";
import type { Partition } from "../item/item-collection.ts";
import type { LostTurnOutcome, MatchState } from "../match/match.ts";

/**
 * A name, and four functions about the main turns. Each turn type gives its own. They are
 * methods, not function properties, so that a turn type can say which move it
 * expects, and which extra fields its match has.
 */
export type TurnType = {
  /**
   * A text that is not empty. It stands for this turn type in a saved game, so
   * it never changes (D134).
   */
  readonly name: string;
  /** Who must act now. */
  positionsToAct(match: MatchState): readonly number[];
  /** The new match, after this move. */
  playMove(
    match: MatchState,
    partition: Partition,
    position: number,
    move: unknown,
  ): MatchState;
  /** The new match, when whoever must act does not play. */
  playLostTurn(
    match: MatchState,
    partition: Partition,
    outcome: LostTurnOutcome,
  ): MatchState;
  /**
   * The new match, with whoever must act next. The same match while the main
   * turn waits for someone.
   */
  nextTurn(match: MatchState, partition: Partition): MatchState;
};

/**
 * Optional limits, in whatever unit the keeper of the match measures. The
 * rules have no clock (D71).
 */
export type TimeLimits = {
  /** Null: no time limit. */
  readonly mainTurn: number | null;
  /** Null: no time limit. */
  readonly response: number | null;
};

/** A move from a player who does not have to act now. It changes nothing. */
export class InvalidActor extends InvalidMove {
  /**
   * @example
   * new InvalidActor("this player does not have to act now", 4, [1]);
   *
   * @param positions Who must act now.
   */
  constructor(reason: string, position: number, positions: readonly number[]) {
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
 * @returns Empty only when the match is over.
 */
export function positionsToAct(
  turnType: TurnType,
  match: MatchState,
): readonly number[] {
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
 * match = submitMove(SequentialMainTurn, match, partition, 1, chosen);
 *
 * @param match Not changed.
 * @param position Who submits the move.
 * @returns A new match.
 * @throws {InvalidActor} When this player does not have to act now.
 * @throws {Error} The error of the move's own module for a move it does not
 *   allow. Then there is no new match, and the player is still on the list.
 */
export function submitMove(
  turnType: TurnType,
  match: MatchState,
  partition: Partition,
  position: number,
  move: unknown,
): MatchState {
  assertActor(turnType, match, position);
  const afterMove =
    match.subTurn === null
      ? turnType.playMove(match, partition, position, move)
      : playSubTurnMove(match, partition, move);
  return continueMatch(turnType, afterMove, partition);
}

/**
 * The time of whoever must act ran out. In a main turn the turn type decides;
 * in a sub turn the engine submits a random allowed move for the player (D73).
 *
 * @example
 * match = runOutOfTime(SequentialMainTurn, match, partition);
 *
 * @param match Not changed. Somebody must act in it.
 * @returns A new match.
 * @throws {Error} When nobody must act, so no time was running.
 */
export function runOutOfTime(
  turnType: TurnType,
  match: MatchState,
  partition: Partition,
): MatchState {
  return playWithoutPlayer(turnType, match, partition, OutOfTime);
}

/**
 * Whoever must act is away. It is the same as when the time runs out, but a
 * lost main turn has another outcome (D143).
 *
 * @example
 * match = playForAway(SequentialMainTurn, match, partition);
 *
 * @param match Not changed. Somebody must act in it.
 * @returns A new match.
 * @throws {Error} When nobody must act.
 */
export function playForAway(
  turnType: TurnType,
  match: MatchState,
  partition: Partition,
): MatchState {
  return playWithoutPlayer(turnType, match, partition, Away);
}

/** @param outcome Of the main turn, if it is lost. */
function playWithoutPlayer(
  turnType: TurnType,
  match: MatchState,
  partition: Partition,
  outcome: LostTurnOutcome,
): MatchState {
  assertSomebodyMustAct(turnType, match);
  if (match.subTurn === null) {
    const afterTurn = turnType.playLostTurn(match, partition, outcome);
    return continueMatch(turnType, afterTurn, partition);
  }
  // The engine acts for this player, with the random state of the match.
  const move = randomChainedMove(match.subTurn, partition, match.randomState);
  const afterChoice = { ...match, randomState: move.randomState };
  const afterTurn = playSubTurnMove(afterChoice, partition, move.chosen);
  return continueMatch(turnType, afterTurn, partition);
}

/**
 * The time limits of a match. A response has the limit of the main turn,
 * unless it has its own.
 *
 * @example
 * createTimeLimits(30); // { mainTurn: 30, response: 30 }
 *
 * @param mainTurn Null or left out: no time limit.
 * @param response Left out: the limit of the main turn.
 */
export function createTimeLimits(
  mainTurn: number | null = null,
  response: number | null = mainTurn,
): TimeLimits {
  return { mainTurn, response };
}

/**
 * The limit of whoever must act now: of a response while a sub turn is open,
 * because the time of the main action has stopped.
 *
 * @example
 * currentTimeLimit(match, createTimeLimits(30, 10)); // 30 with no sub turn
 *
 * @returns Null: no time limit.
 */
export function currentTimeLimit(
  match: MatchState,
  timeLimits: TimeLimits,
): number | null {
  if (match.subTurn === null) {
    return timeLimits.mainTurn;
  }
  return timeLimits.response;
}

/**
 * After a move, or after a player did not play: nobody is next when the match is
 * over, and the main turn waits while a sub turn is open.
 */
function continueMatch(
  turnType: TurnType,
  match: MatchState,
  partition: Partition,
): MatchState {
  if (isMatchOver(match) || match.subTurn !== null) {
    return match;
  }
  return turnType.nextTurn(match, partition);
}

function assertSomebodyMustAct(turnType: TurnType, match: MatchState): void {
  if (positionsToAct(turnType, match).length > 0) {
    return;
  }
  throw new Error(
    "nobody must act, so nobody can lose a turn: expected a match where somebody must act, got one that is over",
  );
}

/** @throws {InvalidActor} When this player does not have to act now. */
function assertActor(
  turnType: TurnType,
  match: MatchState,
  position: number,
): void {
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
