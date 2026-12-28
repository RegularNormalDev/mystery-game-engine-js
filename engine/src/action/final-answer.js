// Spec: prototype/deliverable4/interaction5/action/final-answer
import { ActionOrigin, InvalidMove } from "./action.js";
import { PlayerStatus } from "../shared/player-status.js";
import { pickRandomItems } from "../randomness/randomness.js";
import {
  SubsetKind,
  findSubset,
  hasDuplicate,
} from "../item/item-collection.js";

/** @typedef {import("../item/item-collection.js").Item} Item */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {"Correct" | "Incorrect"} Correctness */
/** @typedef {"Won" | "Lost"} Outcome */
/** @typedef {import("./action.js").Action} Action */
/** @typedef {import("../shared/player-status.js").Status} Status */
/** @typedef {import("../randomness/randomness.js").RandomState} RandomState */

/**
 * Giving a Final Answer: a main action that requires nothing next. main-turn,
 * match and bot use it only through canEndMatch and its five functions.
 */
export const FinalAnswerAction = Object.freeze({
  origin: ActionOrigin.Main,
  requires: null,
  // Its player wins or is eliminated.
  canEndMatch: true,
  acceptMainMove: acceptFinalAnswer,
  outcomeOf: outcomeOfFinalAnswerAction,
  statusAfter: statusAfterFinalAnswer,
  outcomeSeenBy: finalAnswerOutcomeSeenBy,
  randomMainMove: randomFinalAnswer,
});

/** What a final answer means for the player who gives it. */
export const FinalAnswerOutcome = Object.freeze({
  Won: "Won",
  Lost: "Lost",
});

/**
 * An answer that cannot be judged. It is an error and not a game result, so it
 * changes no state and eliminates no one.
 */
export class InvalidFinalAnswer extends InvalidMove {
  /**
   * @example
   * new InvalidFinalAnswer("empty answer", [], 3).reason; // "empty answer"
   *
   * @param {string} reason
   * @param {Item[]} finalAnswer
   * @param {number} expectedSize
   */
  constructor(reason, finalAnswer, expectedSize) {
    const received = JSON.stringify(finalAnswer);
    super(
      reason,
      `${reason}: expected ${expectedSize} distinct items, got ${received}`,
    );
    this.name = "InvalidFinalAnswer";
  }
}

/** The two results a valid final answer can have. */
export const FinalAnswerCorrectness = Object.freeze({
  Correct: "Correct",
  Incorrect: "Incorrect",
});

/**
 * Judges a player's single final answer: it must hold exactly the items of the
 * Final Answer Set, in any order. It changes no state.
 *
 * @example
 * evaluateFinalAnswer(partition, [9, 1, 3]); // "Correct" when the set is 1 3 9
 *
 * @param {Partition} partition Its Final Answer Set is what is judged against.
 * @param {Item[]} finalAnswer
 * @returns {Correctness}
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidFinalAnswer} When the answer is empty, repeats an item, has
 *   an unknown item or has another size.
 */
export function evaluateFinalAnswer(partition, finalAnswer) {
  acceptFinalAnswer(partition, finalAnswer);
  const { items } = findSubset(partition, SubsetKind.FinalAnswerSet);
  const answered = new Set(finalAnswer);
  if (!items.every((item) => answered.has(item))) {
    return FinalAnswerCorrectness.Incorrect;
  }
  return FinalAnswerCorrectness.Correct;
}

/**
 * Accepts a valid answer, correct or incorrect: allowed does not mean correct.
 *
 * @example
 * acceptFinalAnswer(partition, [1, 3, 8]); // [1, 3, 8], although incorrect
 *
 * @param {Partition} partition
 * @param {Item[]} finalAnswer
 * @returns {Item[]} The answer.
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidFinalAnswer} When the answer is empty, repeats an item, has
 *   an unknown item or has another size.
 */
export function acceptFinalAnswer(partition, finalAnswer) {
  const finalAnswerSet = findSubset(partition, SubsetKind.FinalAnswerSet);
  assertFinalAnswerSet(finalAnswerSet, partition);
  const expectedSize = finalAnswerSet.items.length;
  assertValidAnswer(finalAnswer, partition.globalItemSet, expectedSize);
  return finalAnswer;
}

/**
 * The win and lose rule of one answer. It knows nothing about players or turns.
 *
 * @example
 * outcomeOfFinalAnswer(partition, [1, 3, 2]); // "Lost" when the set is 1 3 9
 *
 * @param {Partition} partition
 * @param {Item[]} finalAnswer
 * @returns {Outcome} "Won" or "Lost".
 * @throws {InvalidFinalAnswer} When the answer cannot be judged.
 */
export function outcomeOfFinalAnswer(partition, finalAnswer) {
  const correctness = evaluateFinalAnswer(partition, finalAnswer);
  if (correctness === FinalAnswerCorrectness.Correct) {
    return FinalAnswerOutcome.Won;
  }
  return FinalAnswerOutcome.Lost;
}

/**
 * The outcome of the action: nobody else acts, so both lists are empty.
 *
 * @example
 * outcomeOfFinalAnswerAction(partition, action, [1, 3, 9], [], []); // "Won"
 *
 * @param {Partition} partition
 * @param {Action} action
 * @param {Item[]} finalAnswer The lists of required actions and moves that
 *   every outcomeOf receives are empty here, so they are left out.
 * @returns {Outcome} "Won" or "Lost".
 */
export function outcomeOfFinalAnswerAction(partition, action, finalAnswer) {
  return outcomeOfFinalAnswer(partition, finalAnswer);
}

/**
 * A correct answer wins and ends the match; an incorrect one eliminates, so
 * nobody gives a second Final Answer.
 *
 * @example
 * statusAfterFinalAnswer("Lost"); // "Eliminated"
 *
 * @param {Outcome} outcome
 * @returns {Status}
 */
export function statusAfterFinalAnswer(outcome) {
  if (outcome === FinalAnswerOutcome.Won) {
    return PlayerStatus.Winner;
  }
  return PlayerStatus.Eliminated;
}

/**
 * Nothing in the outcome of a Final Answer is hidden.
 *
 * @example
 * finalAnswerOutcomeSeenBy("Won", 3); // "Won"
 *
 * @param {Outcome} outcome The viewer that every outcomeSeenBy receives is
 *   left out: everyone sees the same.
 * @returns {Outcome}
 */
export function finalAnswerOutcomeSeenBy(outcome) {
  return outcome;
}

/**
 * @param {Item[]} finalAnswer
 * @param {Item[]} globalItemSet
 * @param {number} expectedSize
 */
function assertValidAnswer(finalAnswer, globalItemSet, expectedSize) {
  const reason = answerFault(finalAnswer, globalItemSet, expectedSize);
  if (reason !== null) {
    throw new InvalidFinalAnswer(reason, finalAnswer, expectedSize);
  }
}

/**
 * @param {Item[]} finalAnswer
 * @param {Item[]} globalItemSet
 * @param {number} expectedSize
 * @returns {string | null} The first rule the answer breaks.
 */
function answerFault(finalAnswer, globalItemSet, expectedSize) {
  if (finalAnswer.length === 0) {
    return "empty answer";
  }
  if (hasDuplicate(finalAnswer)) {
    return "duplicate item";
  }
  if (!finalAnswer.every((item) => globalItemSet.includes(item))) {
    return "item is not in the global item set";
  }
  // Strict size, so extra items never give a player an advantage (D1).
  if (finalAnswer.length !== expectedSize) {
    return "size differs from the Final Answer Set";
  }
  return null;
}

/**
 * @param {object | null} finalAnswerSet
 * @param {Partition} partition
 */
function assertFinalAnswerSet(finalAnswerSet, partition) {
  if (finalAnswerSet !== null) {
    return;
  }
  const received = JSON.stringify(partition.subsets);
  throw new Error(
    `the partition has no Final Answer Set: expected a FinalAnswerSet subset, got ${received}`,
  );
}

/**
 * A Final Answer a bot gives: any items of the Global Item Set, correct
 * or not. It looks at the Final Answer Set only for its size.
 *
 * @example
 * randomFinalAnswer(partition, AlwaysLowest).chosen; // [1, 2, 3]
 *
 * @param {Partition} partition
 * @param {RandomState} randomState
 * @returns {import("../randomness/randomness.js").RandomChoice<Item[]>} The move, and the next random state.
 */
export function randomFinalAnswer(partition, randomState) {
  const finalAnswerSet = findSubset(partition, SubsetKind.FinalAnswerSet);
  const size = finalAnswerSet.items.length;
  return pickRandomItems(partition.globalItemSet, size, randomState);
}
