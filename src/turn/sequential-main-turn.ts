// Spec: prototype/deliverable5/interaction4/turn/sequential-main-turn
// SequentialMainTurn, "I go, you go": one player must act, their move is
// resolved at once, and then the next player in turn order who is still in the
// match must act. It follows the blueprint of turn, and holds no rule about
// guesses or Final Answers.
import { playerAt } from "../match/match.ts";
import { entryAt } from "../shared/entry-at.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import { loseMainTurn, playMainAction } from "./main-turn.ts";
import type { Partition } from "../item/item-collection.ts";
import type { LostTurnOutcome, MatchState } from "../match/match.ts";
import type { ChosenAction } from "./main-turn.ts";
import type { TurnType } from "./turn.ts";

/**
 * "I go, you go". In this turn type no move ever waits, so its last two
 * functions do not use the partition they receive.
 */
export const SequentialMainTurn: TurnType = Object.freeze({
  name: "SequentialMainTurn",
  positionsToAct: positionsToActInSequentialMainTurn,
  playMove: playMoveInSequentialMainTurn,
  playLostTurn: playLostTurnInSequentialMainTurn,
  nextTurn: nextTurnInSequentialMainTurn,
});

/**
 * Only the player at the current position must act.
 *
 * @example
 * positionsToActInSequentialMainTurn(startMatch(3, mainActions, AlwaysLowest)); // [1]
 */
export function positionsToActInSequentialMainTurn(
  match: MatchState,
): readonly number[] {
  return [match.currentPosition];
}

/**
 * The move is resolved at once. If the others must respond, the next player
 * in turn order is first.
 *
 * @example
 * playMoveInSequentialMainTurn(match, partition, 1, chosen);
 *
 * @param match Not changed.
 * @param position The current one: submitMove checked it.
 * @returns A new match.
 */
export function playMoveInSequentialMainTurn(
  match: MatchState,
  partition: Partition,
  position: number,
  chosen: ChosenAction,
): MatchState {
  const positions = positionsAfter(position, match.players.length);
  return playMainAction(match, partition, chosen, positions);
}

/**
 * The player loses that turn, and nothing else happens to them.
 *
 * @example
 * playLostTurnInSequentialMainTurn(match, partition, Away).playedTurns.at(-1).outcome; // "Away"
 *
 * @param match Not changed.
 * @returns A new match.
 */
export function playLostTurnInSequentialMainTurn(
  match: MatchState,
  _partition: Partition,
  outcome: LostTurnOutcome,
): MatchState {
  return loseMainTurn(match, outcome);
}

/**
 * The main turn of the next player in turn order who is still in the match.
 *
 * @example
 * nextTurnInSequentialMainTurn(match).currentPosition; // 2 after position 1
 *
 * @param match Not changed.
 * @returns A new match.
 */
export function nextTurnInSequentialMainTurn(match: MatchState): MatchState {
  return advanceTurn(match);
}

/**
 * Moves the turn to the next active player, going around (D5).
 *
 * @example
 * advanceTurn(startMatch(3, mainActions, AlwaysLowest)).currentPosition; // 2
 *
 * @param match Not changed. It is not over.
 * @returns A new match.
 */
export function advanceTurn(match: MatchState): MatchState {
  const active = positionsAfter(
    match.currentPosition,
    match.players.length,
  ).filter(
    (position) => playerAt(match, position).status === PlayerStatus.Active,
  );
  // Never empty: a match that is not over has at least 2 active players.
  return { ...match, currentPosition: entryAt(active, 0) };
}

/**
 * Every position, starting after this one and going around once. It ends with
 * this one: requiredActions leaves that player out of who must respond.
 *
 * @example
 * positionsAfter(2, 3); // [3, 1, 2]
 *
 * @param position From 1 to the player count.
 * @param playerCount At least 2.
 * @throws {Error} With fewer than 2 players or a position outside them.
 */
export function positionsAfter(
  position: number,
  playerCount: number,
): readonly number[] {
  assertPositionOfPlayer(position, playerCount);
  return Array.from(
    { length: playerCount },
    (_, index) => ((position + index) % playerCount) + 1,
  );
}

function assertPositionOfPlayer(position: number, playerCount: number): void {
  if (playerCount < 2) {
    throw new Error(
      `at least 2 players are needed: expected a count of 2 or more, got ${playerCount}`,
    );
  }
  if (position < 1 || position > playerCount) {
    throw new Error(
      `the position must be in the match: expected 1 to ${playerCount}, got ${position}`,
    );
  }
}
