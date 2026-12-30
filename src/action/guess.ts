// Spec: prototype/deliverable5/interaction4/action/guess
// Checks a player's guess, asks the others to respond and says who may know
// what. It never reads the items of the Final Answer Set or of a Player Set,
// so an outcome cannot reveal them.
import { GuessingResponseAction, ResponseType } from "./guessing-response.ts";
import { ActionOrigin, InvalidMove } from "./action.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import {
  finalAnswerSetOf,
  itemsFrom,
  validateItems,
} from "../item/item-collection.ts";
import { isInvalid, neverInvalid } from "../shared/verdict.ts";
import { Hidden } from "../shared/hidden.ts";
import { pickRandomItems } from "../randomness/randomness.ts";
import type { Item, Partition } from "../item/item-collection.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Status } from "../shared/player-status.ts";
import type {
  ChainedAction,
  MainAction,
  MainActionKind,
  PlayerMove,
} from "./action.ts";
import type { Response } from "./guessing-response.ts";

export { Hidden };

export type GuessOutcome = {
  readonly guesserPosition: number;
  readonly guess: readonly Item[];
  readonly skippedBy: readonly number[];
  /** Null when everyone skipped. */
  readonly shownBy: number | null;
  /** Null when everyone skipped. */
  readonly shownItem: Item | typeof Hidden | null;
};

/**
 * Making a guess: a main action that requires the others to respond. main-turn,
 * match and bot use it only through canEndMatch and its five functions.
 */
export const GuessAction: MainActionKind<readonly Item[], GuessOutcome> =
  Object.freeze({
    name: "GuessAction",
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
   */
  constructor(reason: string, guess: readonly Item[], expectedSize: number) {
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
 * @returns The accepted guess.
 * @throws {Error} When the partition has no Final Answer Set.
 * @throws {InvalidGuess} When the guess breaks an item rule or the size.
 */
export function acceptGuess(
  partition: Partition,
  guess: unknown,
): readonly Item[] {
  const { length } = finalAnswerSetOf(partition).items;
  const items = itemsFrom(guess);
  const reason = guessFault(partition.globalItemSet, items, length);
  if (reason !== null) {
    throw new InvalidGuess(reason, items, length);
  }
  return items;
}

/**
 * The outcome of the action, once its sub turn is over. The partition is not
 * passed on, so the outcome cannot reveal a set.
 *
 * @example
 * outcomeOfGuessAction(partition, guessAction, [3, 7], required, moves).shownBy;
 *
 * @throws {Error} When the responses are not one whole sub turn.
 */
export function outcomeOfGuessAction(
  partition: Partition,
  guessAction: MainAction,
  guess: readonly Item[],
  required: readonly ChainedAction[],
  responses: readonly PlayerMove<Response>[],
): GuessOutcome {
  return outcomeOfGuess(guessAction, guess, required, responses);
}

/**
 * Nobody wins, loses or is eliminated by a guess, also when its items are the
 * items of the Final Answer Set.
 *
 * @example
 * statusAfterGuess(outcome); // "Active"
 *
 * @returns Always Active: the outcome it receives does not matter.
 */
export function statusAfterGuess(): Status {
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
 * @param required From requiredActions.
 * @param responses A Response for each, in the order given.
 * @throws {Error} When the responses are not one whole sub turn.
 */
export function outcomeOfGuess(
  guessAction: MainAction,
  guess: readonly Item[],
  required: readonly ChainedAction[],
  responses: readonly PlayerMove<Response>[],
): GuessOutcome {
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
 * @returns A copy, with the item hidden from the others, or the outcome itself.
 */
export function guessOutcomeSeenBy(
  outcome: GuessOutcome,
  viewerPosition: number,
): GuessOutcome {
  // A saved game can leave out what is null.
  const shownBy = outcome.shownBy ?? null;
  if (shownBy === null) {
    return { ...outcome, shownBy, shownItem: null };
  }
  if ([outcome.guesserPosition, shownBy].includes(viewerPosition)) {
    return outcome;
  }
  return { ...outcome, shownItem: Hidden };
}

/** @returns The first rule the guess breaks. */
function guessFault(
  globalItemSet: readonly Item[],
  guess: readonly Item[],
  expectedSize: number,
): string | null {
  const check = validateItems(globalItemSet, guess, "guess");
  if (isInvalid(check)) {
    return check.reason;
  }
  if (guess.length !== expectedSize) {
    return "size differs from the Final Answer Set";
  }
  return null;
}

function areInOrder(
  required: readonly ChainedAction[],
  responses: readonly PlayerMove<Response>[],
): boolean {
  return responses.every(
    ({ position }, index) => required[index]?.actorPosition === position,
  );
}

/**
 * Nobody is left out, the guesser never responds and one item at most is shown.
 *
 * @param shown The first response that shows.
 */
function assertWholeSubTurn(
  required: readonly ChainedAction[],
  responses: readonly PlayerMove<Response>[],
  shown: PlayerMove<Response> | undefined,
): void {
  const received = JSON.stringify(responses);
  const ordered = "respondedBy is the start of responders, in order";
  assertThat(areInOrder(required, responses), ordered, received);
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

function assertThat(holds: boolean, expected: string, received: string): void {
  if (!holds) {
    throw new Error(`expected ${expected}, got responses ${received}`);
  }
}

/**
 * A guess a bot makes: any items of the Global Item Set, like the guess
 * of a player, so it may bluff too. Only the size of the Final Answer Set is
 * used, never its items.
 *
 * @example
 * randomGuess(partition, AlwaysLowest).chosen; // [1, 2]
 *
 * @returns The move, and the next random state.
 */
export function randomGuess(
  partition: Partition,
  randomState: RandomState,
): RandomChoice<readonly Item[]> {
  const size = finalAnswerSetOf(partition).items.length;
  return neverInvalid(
    pickRandomItems(partition.globalItemSet, size, randomState),
  );
}
