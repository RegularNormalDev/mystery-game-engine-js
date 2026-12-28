// Spec: prototype/deliverable4/interaction5/action/guess
// Checks a player's guess, asks the others to respond and says who may know
// what. It never reads the items of the Final Answer Set or of a Player Set,
// so an outcome cannot reveal them.
import { GuessingResponseAction, ResponseType } from "./guessing-response.js";
import { ActionOrigin, InvalidMove } from "./action.js";
import { PlayerStatus } from "../shared/player-status.ts";
import {
  SubsetKind,
  findSubset,
  validateItems,
} from "../item/item-collection.ts";
import { isInvalid } from "../shared/verdict.ts";
import { Hidden } from "../shared/hidden.ts";
import { pickRandomItems } from "../randomness/randomness.ts";

export { Hidden };

/** @typedef {import("./action.js").Action} Action */
/** @typedef {import("../item/item-collection.ts").Item} Item */
/** @typedef {import("../item/item-collection.ts").Partition} Partition */
/** @typedef {import("./guessing-response.js").Response} Response */
/** @typedef {import("./action.js").PlayerMove} PlayerMove */
/** @typedef {import("../randomness/randomness.ts").RandomState} RandomState */
/** @typedef {import("../shared/player-status.ts").Status} Status */
/**
 * @typedef {object} GuessOutcome
 * @property {number} guesserPosition
 * @property {Item[]} guess
 * @property {number[]} skippedBy
 * @property {number | null} shownBy Null when everyone skipped.
 * @property {Item | "Hidden" | null} shownItem Null when everyone skipped.
 */

/**
 * Making a guess: a main action that requires the others to respond. main-turn,
 * match and bot use it only through canEndMatch and its five functions.
 */
export const GuessAction = Object.freeze({
  origin: ActionOrigin.Main,
  requires: GuessingResponseAction,
  // A match with only guesses would never end.
  canEndMatch: false,
  acceptMainMove: acceptGuess,
  outcomeOf: outcomeOfGuessAction,
  statusAfter: statusAfterGuess,
  outcomeSeenBy: guessOutcomeSeenBy,
  randomMainMove: randomGuess,
});

/** A guess that cannot be made. It changes nothing, and nobody is asked. */
export class InvalidGuess extends InvalidMove {
  /**
   * @example
   * new InvalidGuess("duplicate item", [3, 3], 2).reason; // "duplicate item"
   *
   * @param {string} reason
   * @param {Item[]} guess
   * @param {number} expectedSize
   */
  constructor(reason, guess, expectedSize) {
    const received = JSON.stringify(guess);
    super(
      reason,
      `${reason}: expected ${expectedSize} distinct global items, got ${received}`,
    );
    this.name = "InvalidGuess";
  }
}

/**
 * Checks a guess: distinct global items, as many as the Final Answer Set has.
 *
 * @example
 * acceptGuess(partition, [3, 7]); // [3, 7] when there are 2 items to guess
 *
 * @param {Partition} partition
 * @param {Item[]} guess
 * @returns {Item[]} The accepted guess.
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidGuess} When the guess breaks an item rule or the size.
 */
export function acceptGuess(partition, guess) {
  const finalAnswerSet = findSubset(partition, SubsetKind.FinalAnswerSet);
  assertFinalAnswerSet(finalAnswerSet, partition);

  const { length } = finalAnswerSet.items;
  const reason = guessFault(partition.globalItemSet, guess, length);
  if (reason !== null) {
    throw new InvalidGuess(reason, guess, length);
  }
  return guess;
}

/**
 * The outcome of the action, once its sub turn is over. The partition is not
 * passed on, so the outcome cannot reveal a set.
 *
 * @example
 * outcomeOfGuessAction(partition, guessAction, [3, 7], required, moves).shownBy;
 *
 * @param {Partition} partition
 * @param {Action} guessAction
 * @param {Item[]} guess
 * @param {Action[]} required
 * @param {PlayerMove[]} responses
 * @returns {GuessOutcome}
 * @throws {Error} When the responses are not one whole sub turn.
 */
export function outcomeOfGuessAction(
  partition,
  guessAction,
  guess,
  required,
  responses,
) {
  return outcomeOfGuess(guessAction, guess, required, responses);
}

/**
 * Nobody wins, loses or is eliminated by a guess, also when its items are the
 * items of the Final Answer Set.
 *
 * @example
 * statusAfterGuess(outcome); // "Active"
 *
 * @returns {Status} Always Active: the outcome it receives does not matter.
 */
export function statusAfterGuess() {
  return PlayerStatus.Active;
}

/**
 * What a guess gets back, once its sub turn is over. The full outcome stays
 * inside the engine: give players what guessOutcomeSeenBy returns.
 *
 * @example
 * outcomeOfGuess(guessAction, [3, 7], required, [
 *   { position: 1, move: { type: "Show", item: 3 } },
 * ]).shownBy; // 1
 *
 * @param {Action} guessAction
 * @param {Item[]} guess
 * @param {Action[]} required From requiredActions.
 * @param {PlayerMove[]} responses A Response for each, in the order given.
 * @returns {GuessOutcome}
 * @throws {Error} When the responses are not one whole sub turn.
 */
export function outcomeOfGuess(guessAction, guess, required, responses) {
  const shown = responses.find(({ move }) => move.type === ResponseType.Show);
  assertWholeSubTurn(required, responses, shown);

  return {
    guesserPosition: guessAction.actorPosition,
    guess: [...guess],
    skippedBy: responses
      .filter(({ move }) => move.type === ResponseType.Skip)
      .map(({ position }) => position),
    shownBy: shown?.position ?? null,
    shownItem: shown?.move.item ?? null,
  };
}

/**
 * Only the guesser and the player who showed an item know which one it was.
 *
 * @example
 * guessOutcomeSeenBy(outcome, 1).shownItem; // "Hidden" when 2 asked and 3 showed
 *
 * @param {GuessOutcome} outcome
 * @param {number} viewerPosition
 * @returns {GuessOutcome} A copy with the item hidden, or the outcome itself.
 */
export function guessOutcomeSeenBy(outcome, viewerPosition) {
  const { shownBy, guesserPosition } = outcome;
  if (shownBy === null || [guesserPosition, shownBy].includes(viewerPosition)) {
    return outcome;
  }
  return { ...outcome, shownItem: Hidden };
}

/**
 * @param {Item[]} globalItemSet
 * @param {Item[]} guess
 * @param {number} expectedSize
 * @returns {string | null} The first rule the guess breaks.
 */
function guessFault(globalItemSet, guess, expectedSize) {
  const check = validateItems(globalItemSet, guess, "guess");
  if (isInvalid(check)) {
    return check.reason;
  }
  if (guess.length !== expectedSize) {
    return "size differs from the Final Answer Set";
  }
  return null;
}

/**
 * Nobody is left out, the guesser never responds and one item at most is shown.
 *
 * @param {Action[]} required
 * @param {PlayerMove[]} responses
 * @param {PlayerMove | undefined} shown The first response that shows.
 */
function assertWholeSubTurn(required, responses, shown) {
  const inOrder = responses.every(
    ({ position }, index) => required[index]?.actorPosition === position,
  );
  const received = JSON.stringify(responses);
  const ordered = "respondedBy is the start of responders, in order";
  assertThat(inOrder, ordered, received);
  assertThat(
    shown === undefined || shown === responses.at(-1),
    "shown is none or shown is the last of responses",
    received,
  );
  assertThat(
    shown !== undefined || responses.length === required.length,
    "shown is not none or size(responses) is equal to size(responders)",
    received,
  );
}

/**
 * @param {boolean} holds
 * @param {string} expected
 * @param {string} received
 */
function assertThat(holds, expected, received) {
  if (!holds) {
    throw new Error(`expected ${expected}, got responses ${received}`);
  }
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
 * A guess a bot makes: any items of the Global Item Set, like the guess
 * of a player, so it may bluff too. Only the size of the Final Answer Set is
 * used, never its items.
 *
 * @example
 * randomGuess(partition, AlwaysLowest).chosen; // [1, 2]
 *
 * @param {Partition} partition
 * @param {RandomState} randomState
 * @returns {import("../randomness/randomness.ts").RandomChoice<Item[]>} The move, and the next random state.
 */
export function randomGuess(partition, randomState) {
  const finalAnswerSet = findSubset(partition, SubsetKind.FinalAnswerSet);
  const size = finalAnswerSet.items.length;
  return pickRandomItems(partition.globalItemSet, size, randomState);
}
