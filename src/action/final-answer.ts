// Spec: prototype/deliverable5/interaction3/action/final-answer
import { ActionOrigin, InvalidMove } from "./action.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import { pickRandomItems } from "../randomness/randomness.ts";
import { neverInvalid } from "../shared/verdict.ts";
import {
  finalAnswerSetOf,
  hasDuplicate,
  itemsFrom,
} from "../item/item-collection.ts";
import type { Item, Partition } from "../item/item-collection.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Status } from "../shared/player-status.ts";
import type { MainAction, MainActionKind } from "./action.ts";

/**
 * Giving a Final Answer: a main action that requires nothing next. main-turn,
 * match and bot use it only through canEndMatch and its five functions.
 */
export const FinalAnswerAction: MainActionKind<
  readonly Item[],
  FinalAnswerOutcome
> = Object.freeze({
  name: "FinalAnswerAction",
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
} as const);
export type FinalAnswerOutcome =
  (typeof FinalAnswerOutcome)[keyof typeof FinalAnswerOutcome];

/**
 * An answer that cannot be judged. It is an error and not a game result, so it
 * changes no state and eliminates no one.
 */
export class InvalidFinalAnswer extends InvalidMove {
  /**
   * @example
   * new InvalidFinalAnswer("empty answer", [], 3).reason; // "empty answer"
   */
  constructor(
    reason: string,
    finalAnswer: readonly Item[],
    expectedSize: number,
  ) {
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
} as const);
export type FinalAnswerCorrectness =
  (typeof FinalAnswerCorrectness)[keyof typeof FinalAnswerCorrectness];

/**
 * Judges a player's single final answer: it must hold exactly the items of the
 * Final Answer Set, in any order. It changes no state.
 *
 * @example
 * evaluateFinalAnswer(partition, [9, 1, 3]); // "Correct" when the set is 1 3 9
 *
 * @param partition Its Final Answer Set is what is judged against.
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidFinalAnswer} When the answer is empty, repeats an item, has
 *   an unknown item or has another size.
 */
export function evaluateFinalAnswer(
  partition: Partition,
  finalAnswer: readonly Item[],
): FinalAnswerCorrectness {
  acceptFinalAnswer(partition, finalAnswer);
  const { items } = finalAnswerSetOf(partition);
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
 * @returns The answer.
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidFinalAnswer} When the answer is empty, repeats an item, has
 *   an unknown item or has another size.
 */
export function acceptFinalAnswer(
  partition: Partition,
  finalAnswer: unknown,
): readonly Item[] {
  const expectedSize = finalAnswerSetOf(partition).items.length;
  const items = itemsFrom(finalAnswer);
  assertValidAnswer(items, partition.globalItemSet, expectedSize);
  return items;
}

/**
 * The win and lose rule of one answer. It knows nothing about players or turns.
 *
 * @example
 * outcomeOfFinalAnswer(partition, [1, 3, 2]); // "Lost" when the set is 1 3 9
 *
 * @returns "Won" or "Lost".
 * @throws {InvalidFinalAnswer} When the answer cannot be judged.
 */
export function outcomeOfFinalAnswer(
  partition: Partition,
  finalAnswer: readonly Item[],
): FinalAnswerOutcome {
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
 * @param finalAnswer The lists of required actions and moves that
 *   every outcomeOf receives are empty here, so they are left out.
 * @returns "Won" or "Lost".
 */
export function outcomeOfFinalAnswerAction(
  partition: Partition,
  action: MainAction,
  finalAnswer: readonly Item[],
): FinalAnswerOutcome {
  return outcomeOfFinalAnswer(partition, finalAnswer);
}

/**
 * A correct answer wins and ends the match; an incorrect one eliminates, so
 * nobody gives a second Final Answer.
 *
 * @example
 * statusAfterFinalAnswer("Lost"); // "Eliminated"
 */
export function statusAfterFinalAnswer(outcome: FinalAnswerOutcome): Status {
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
 * @param outcome The viewer that every outcomeSeenBy receives is
 *   left out: everyone sees the same.
 */
export function finalAnswerOutcomeSeenBy(
  outcome: FinalAnswerOutcome,
): FinalAnswerOutcome {
  return outcome;
}

function assertValidAnswer(
  finalAnswer: readonly Item[],
  globalItemSet: readonly Item[],
  expectedSize: number,
): void {
  const reason = answerFault(finalAnswer, globalItemSet, expectedSize);
  if (reason !== null) {
    throw new InvalidFinalAnswer(reason, finalAnswer, expectedSize);
  }
}

/** @returns The first rule the answer breaks. */
function answerFault(
  finalAnswer: readonly Item[],
  globalItemSet: readonly Item[],
  expectedSize: number,
): string | null {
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
 * A Final Answer a bot gives: any items of the Global Item Set, correct
 * or not. It looks at the Final Answer Set only for its size.
 *
 * @example
 * randomFinalAnswer(partition, AlwaysLowest).chosen; // [1, 2, 3]
 *
 * @returns The move, and the next random state.
 */
export function randomFinalAnswer(
  partition: Partition,
  randomState: RandomState,
): RandomChoice<readonly Item[]> {
  const size = finalAnswerSetOf(partition).items.length;
  return neverInvalid(
    pickRandomItems(partition.globalItemSet, size, randomState),
  );
}
