// Spec: prototype/deliverable4/interaction4/bot
import { availableMainActions } from "../match/match.js";
import { isOneTimeIn, pickOneOf } from "../randomness/randomness.js";
import { randomChainedMove } from "../turn/sub-turn.js";

/** @typedef {import("../action/action.js").ActionKind} ActionKind */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {import("../match/match.js").Match} Match */
/** @typedef {import("../randomness/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../turn/main-turn.js").ChosenAction} ChosenAction */

/** On average, a bot picks an ending action on 1 of these main turns (D100). */
export const BotTurnsPerEndingAction = 5;

/**
 * The move of the bot that must act now: a main action and its random move,
 * or one of its allowed moves in a sub turn. It names no action, so a new
 * kind needs no change here (D99).
 *
 * @example
 * botMove(startMatch(3, mainActions), partition, (low) => low);
 * // { kind: FinalAnswerAction, move: [1, 2] }
 *
 * @param {Match} match
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {ChosenAction | unknown} A ChosenAction for a main turn, or a chained move.
 */
export function botMove(match, partition, randomInteger) {
  if (match.subTurn !== null) {
    return randomChainedMove(match.subTurn, partition, randomInteger);
  }
  const kind = botMainAction(availableMainActions(match), randomInteger);
  return { kind, move: kind.randomMainMove(partition, randomInteger) };
}

/**
 * Picks the main action of a bot. An ending action has its turn 1 time in
 * BotTurnsPerEndingAction, so a bot does not end the match at once; when all
 * the available actions are of one sort, each has the same chance.
 *
 * @example
 * botMainAction([GuessAction, FinalAnswerAction], (low) => low); // FinalAnswerAction
 *
 * @param {ActionKind[]} available At least one.
 * @param {RandomInteger} randomInteger
 * @returns {ActionKind}
 * @throws {Error} With no main action.
 */
export function botMainAction(available, randomInteger) {
  assertAvailable(available);
  const ending = available.filter((kind) => kind.canEndMatch);
  const others = available.filter((kind) => !kind.canEndMatch);
  if (others.length === 0) {
    return pickOneOf(ending, randomInteger);
  }
  if (ending.length === 0) {
    return pickOneOf(others, randomInteger);
  }
  if (isOneTimeIn(BotTurnsPerEndingAction, randomInteger)) {
    return pickOneOf(ending, randomInteger);
  }
  return pickOneOf(others, randomInteger);
}

/** @param {ActionKind[]} available */
function assertAvailable(available) {
  if (available.length === 0) {
    throw new Error(
      "precondition failed: available is not empty: expected at least one main action, got []",
    );
  }
}
