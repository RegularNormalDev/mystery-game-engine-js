// Spec: prototype/deliverable5/interaction1/bot
import { availableMainActions } from "../match/match.ts";
import { isOneTimeIn, pickOneOf } from "../randomness/randomness.ts";
import { randomChainedMove } from "../turn/sub-turn.ts";
import type { MainActionKind } from "../action/action.ts";
import type { Partition } from "../item/item-collection.ts";
import type { MatchState } from "../match/match.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { ChosenAction } from "../turn/main-turn.ts";

/** On average, a bot picks an ending action on 1 of these main turns (D100). */
export const BotTurnsPerEndingAction = 5;

/**
 * The move of the bot that must act now: a main action and its random move,
 * or one of its allowed moves in a sub turn. It names no action, so a new
 * kind needs no change here (D99).
 *
 * @example
 * botMove(startMatch(3, mainActions, AlwaysLowest), partition).chosen;
 * // { kind: FinalAnswerAction, move: [1, 2] }
 *
 * It uses the random state of the match, and returns the next one with the
 * move. The match still has the old one: whoever submits the move puts the
 * next one in it first.
 *
 * @returns A ChosenAction for a main
 *   turn, or a chained move, with the next random state.
 */
export function botMove(
  match: MatchState,
  partition: Partition,
): RandomChoice<unknown> {
  if (match.subTurn !== null) {
    return randomChainedMove(match.subTurn, partition, match.randomState);
  }
  const picked = botMainAction(availableMainActions(match), match.randomState);
  const kind = picked.chosen;
  const move = kind.randomMainMove(partition, picked.randomState);
  const chosen: ChosenAction = { kind, move: move.chosen };
  return {
    chosen,
    randomState: move.randomState,
  };
}

/**
 * Picks the main action of a bot. An ending action has its turn 1 time in
 * BotTurnsPerEndingAction, so a bot does not end the match at once; when all
 * the available actions are of one sort, each has the same chance.
 *
 * @example
 * botMainAction([GuessAction, FinalAnswerAction], AlwaysLowest).chosen; // FinalAnswerAction
 *
 * @param available At least one.
 * @throws {Error} With no main action.
 */
export function botMainAction(
  available: readonly MainActionKind[],
  randomState: RandomState,
): RandomChoice<MainActionKind> {
  assertAvailable(available);
  const ending = available.filter((kind) => kind.canEndMatch);
  const others = available.filter((kind) => !kind.canEndMatch);
  if (others.length === 0) {
    return pickOneOf(ending, randomState);
  }
  if (ending.length === 0) {
    return pickOneOf(others, randomState);
  }
  const endsNow = isOneTimeIn(BotTurnsPerEndingAction, randomState);
  if (endsNow.chosen) {
    return pickOneOf(ending, endsNow.randomState);
  }
  return pickOneOf(others, endsNow.randomState);
}

function assertAvailable(available: readonly MainActionKind[]): void {
  if (available.length === 0) {
    throw new Error(
      "precondition failed: available is not empty: expected at least one main action, got []",
    );
  }
}
