// Spec: prototype/deliverable5/interaction3/action/guessing-response
// How a player may respond to a guess. Who responds, and when, is decided
// elsewhere.
import { ActionOrigin, InvalidMove } from "./action.ts";
import { SubsetKind, findSubset } from "../item/item-collection.ts";
import type { ChainedActionKind } from "./action.ts";
import type { Item, Partition } from "../item/item-collection.ts";

export const ResponseType = Object.freeze({
  Show: "Show",
  Skip: "Skip",
} as const);

/** Only Show has an item, so only one item can ever be shown. */
export type Response =
  | { readonly type: typeof ResponseType.Show; readonly item: Item }
  | { readonly type: typeof ResponseType.Skip; readonly item?: never };

/**
 * Responding to a guess: a chained action that requires nothing next. sub-turn
 * runs the responses through its three functions, so it holds no guess rule.
 * What a client sent is only compared with the allowed responses, so anything
 * else is refused.
 */
export const GuessingResponseAction: ChainedActionKind<
  readonly Item[],
  Response
> = Object.freeze({
  name: "GuessingResponseAction",
  origin: ActionOrigin.Chained,
  requires: null,
  allowedMoves: allowedResponsesFor,
  acceptChainedMove: acceptResponse,
  endsSubTurn: isItemShown,
});

/** A response the rules do not allow. It changes nothing. */
export class InvalidResponse extends InvalidMove {
  /**
   * @example
   * new InvalidResponse("a matching item must be shown", { type: "Skip" }, [4]);
   */
  constructor(reason: string, response: Response, matching: readonly Item[]) {
    const allowed = JSON.stringify(allowedResponses(matching));
    const received = JSON.stringify(response);
    super(reason, `${reason}: expected one of ${allowed}, got ${received}`);
    this.name = "InvalidResponse";
  }
}

/**
 * The guessed items that the responder holds.
 *
 * @example
 * matchingItems(partition, 1, [1, 4]); // [4] when player 1 holds 3 4 5
 *
 * @param guess Already accepted by guess, so it is not checked here.
 * @throws {Error} When the responder holds no Player Set.
 */
export function matchingItems(
  partition: Partition,
  responderPosition: number,
  guess: readonly Item[],
): readonly Item[] {
  const playerSet = findSubset(
    partition,
    SubsetKind.PlayerSet,
    responderPosition,
  );
  if (playerSet === null) {
    throw new Error(
      `the responder has no Player Set: expected a PlayerSet owned by position ${responderPosition}, got none`,
    );
  }
  return guess.filter((item) => playerSet.items.includes(item));
}

/**
 * With no match the responder must skip; otherwise one match must be shown.
 *
 * @example
 * allowedResponses([]); // [{ type: "Skip" }]
 *
 * @returns One entry means the responder has no choice.
 */
export function allowedResponses(
  matching: readonly Item[],
): readonly Response[] {
  if (matching.length === 0) {
    return [{ type: ResponseType.Skip }];
  }
  return matching.map((item) => ({ type: ResponseType.Show, item }));
}

/**
 * Checks the responder's choice. The choice itself is an input.
 *
 * @example
 * acceptResponse(partition, 1, [1, 4], { type: "Show", item: 4 });
 *
 * @returns The accepted response.
 * @throws {InvalidResponse} When the rules do not allow the response.
 */
export function acceptResponse(
  partition: Partition,
  responderPosition: number,
  guess: readonly Item[],
  response: Response,
): Response {
  const matching = matchingItems(partition, responderPosition, guess);
  const accepted = allowedResponses(matching).find(
    (allowed) =>
      allowed.type === response.type && allowed.item === response.item,
  );
  if (accepted) {
    return accepted;
  }
  throw new InvalidResponse(
    refusalReason(matching, response),
    response,
    matching,
  );
}

/**
 * The responses this player may give to the guess.
 *
 * @example
 * allowedResponsesFor(partition, 2, [5, 7]); // [{ type: "Show", item: 5 }]
 *
 * @throws {Error} When the responder has no Player Set.
 */
export function allowedResponsesFor(
  partition: Partition,
  responderPosition: number,
  guess: readonly Item[],
): readonly Response[] {
  return allowedResponses(matchingItems(partition, responderPosition, guess));
}

/**
 * A Show ends the sub turn: the players after the responder are not asked.
 *
 * @example
 * isItemShown({ type: "Skip" }); // false
 */
export function isItemShown(response: Response): boolean {
  return response.type === ResponseType.Show;
}

/** @param response A refused one. */
function refusalReason(matching: readonly Item[], response: Response): string {
  if (matching.length === 0) {
    return "no matching item: the response must be Skip";
  }
  if (response.type === ResponseType.Skip) {
    return "a matching item must be shown";
  }
  return "only a matching item can be shown";
}
