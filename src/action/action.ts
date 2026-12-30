// Spec: prototype/deliverable5/interaction3/action/action
// What every action has in common: who must act, who submits the move, whether
// there is a choice and what is required next. It never looks inside a move, so
// a new kind of action needs no change here. Each kind gives its own functions,
// and main-turn, sub-turn and match only use those (D82).
import { pickOneOf } from "../randomness/randomness.ts";
import { VALID, invalid } from "../shared/verdict.ts";
import type { Partition } from "../item/item-collection.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Status } from "../shared/player-status.ts";
import type { Check } from "../shared/verdict.ts";

/** Picked by a player, or only required by another action. */
export const ActionOrigin = Object.freeze({
  Main: "Main",
  Chained: "Chained",
} as const);

/**
 * A kind is a fixed value of the module that defines it, like a name. Its
 * functions are not data of a match.
 *
 * Every function of a kind is a rule, also in a kind that a client adds: it
 * returns its result and changes nothing it receives. Only randomMainMove
 * makes a random choice. It uses the random state that it receives, returns
 * the move with the next one, and has no random numbers of its own (D88). The
 * Engine cannot look inside a function to check this; a scale run helps to find a
 * mistake (see R12 of scale-run).
 */
export type ActionKind = MainActionKind | ChainedActionKind;

/**
 * An action a player picks on their turn. `Move` and `Outcome` belong to the
 * kind: the modules that play it never look inside them, so for those they are
 * unknown. acceptMainMove receives what a client sent, and only a move that it
 * returned reaches the others. They are methods, not function properties, so
 * that a kind with its own types can be used where they are unknown.
 */
export type MainActionKind<Move = unknown, Outcome = unknown> = {
  /**
   * A text that is not empty. It stands for this kind in a saved game, so it
   * never changes (D134).
   */
  readonly name: string;
  readonly origin: typeof ActionOrigin.Main;
  /** The chained kind it requires next. */
  readonly requires?: ChainedActionKind | null;
  /** True when statusAfter can give Winner or Eliminated: the last player left wins. */
  readonly canEndMatch: boolean;
  /** The move, or the error of its module when it is not allowed. */
  readonly acceptMainMove: (partition: Partition, move: unknown) => Move;
  /** What the action leads to. Both lists are empty when it requires nothing. */
  outcomeOf(
    partition: Partition,
    action: MainAction,
    move: Move,
    required: readonly ChainedAction[],
    moves: readonly PlayerMove[],
  ): Outcome;
  /** The status of the actor after it: Active when nothing changes. */
  statusAfter(outcome: Outcome): Status;
  /** The outcome, with Hidden instead of what this player may not know. */
  outcomeSeenBy(outcome: Outcome, viewerPosition: number): Outcome;
  /** An allowed move, picked at random, for a bot, with the next random state. */
  readonly randomMainMove: (
    partition: Partition,
    randomState: RandomState,
  ) => RandomChoice<Move>;
};

/**
 * An action the other players must do after a main one. `MainMove` is the move
 * of that main action. Its functions are methods for the same reason.
 */
export type ChainedActionKind<MainMove = unknown, Move = unknown> = {
  /** As in a main kind. Two main kinds can require the same chained one. */
  readonly name: string;
  readonly origin: typeof ActionOrigin.Chained;
  /** A chained kind cannot require another one yet. */
  readonly requires?: null;
  /** The moves this player can submit. */
  allowedMoves(
    partition: Partition,
    position: number,
    mainMove: MainMove,
  ): readonly Move[];
  /** The move, or the error of its module when it is not allowed. */
  acceptChainedMove(
    partition: Partition,
    position: number,
    mainMove: MainMove,
    move: unknown,
  ): Move;
  /** True when nobody after this player has to act. */
  endsSubTurn(move: Move): boolean;
};

/**
 * What a client gives as a kind, before validateMainAction has checked it: it
 * may lack anything.
 */
export type UncheckedKind = {
  readonly name?: unknown;
  readonly origin?: unknown;
  readonly requires?: UncheckedKind | null;
  readonly [property: string]: unknown;
};

/** A move, and the player it was submitted for. */
export type PlayerMove<Move = unknown> = {
  readonly position: number;
  readonly move: Move;
};

export type Action<Kind extends ActionKind = ActionKind> = {
  readonly kind: Kind;
  readonly actorPosition: number;
};
export type MainAction = Action<MainActionKind>;
export type ChainedAction = Action<ChainedActionKind>;

// What each kind must give, so that the other modules can ask it (D82, D88).
const mainKindProperties = [
  "canEndMatch",
  "acceptMainMove",
  "outcomeOf",
  "statusAfter",
  "outcomeSeenBy",
  "randomMainMove",
];
const chainedKindProperties = [
  "allowedMoves",
  "acceptChainedMove",
  "endsSubTurn",
];

/**
 * The generic error about a move (D92). Its contract is to give a reason. The
 * error of each action is more specific and extends it, so whoever plays the
 * moves only has to know this one.
 */
export class InvalidMove extends Error {
  readonly reason: string;

  /**
   * @example
   * new InvalidMove("this move is not allowed").reason; // "this move is not allowed"
   *
   * @param message Says more, such as the move received.
   */
  constructor(reason: string, message = reason) {
    super(message);
    this.name = "InvalidMove";
    this.reason = reason;
  }
}

export const ActionChoice = Object.freeze({
  Active: "ActiveAction",
  Passive: "PassiveAction",
} as const);

export const MoveSubmitter = Object.freeze({
  Actor: "Actor",
  Engine: "Engine",
} as const);

/**
 * The action a player picks on their turn.
 *
 * @example
 * startMainAction(FinalAnswerAction, 1, false); // { kind, actorPosition: 1 }
 *
 * @param kind A main one.
 * @throws {Error} For a chained kind or an eliminated actor.
 */
export function startMainAction(
  kind: ActionKind,
  actorPosition: number,
  actorIsEliminated: boolean,
): MainAction {
  assertOrigin(kind, ActionOrigin.Main);
  if (actorIsEliminated) {
    throw new Error(
      `the actor is eliminated: expected a player still in the match, got position ${actorPosition}`,
    );
  }
  return { kind, actorPosition };
}

/**
 * The chained actions an action asks of every other player, eliminated ones
 * included.
 *
 * @example
 * requiredActions(startMainAction(FinalAnswerAction, 1, false), [1, 2]); // []
 *
 * @param positions Every player, in sub turn order.
 * @returns In the order of `positions`.
 * @throws {Error} When the required kind is not chained.
 */
export function requiredActions(
  action: Action,
  positions: readonly number[],
): readonly ChainedAction[] {
  const kind = action.kind.requires;
  if (isNothing(kind)) {
    return [];
  }
  assertOrigin(kind, ActionOrigin.Chained);
  return positions
    .filter((position) => position !== action.actorPosition)
    .map((actorPosition) => ({ kind, actorPosition }));
}

/**
 * Whether the actor has a choice. Counted each time, never stored in the kind.
 *
 * @example
 * activeOrPassive([{ type: "Skip" }]); // "PassiveAction"
 *
 * @param allowedMoves At least one.
 * @throws {Error} With no allowed move.
 */
export function activeOrPassive(
  allowedMoves: readonly unknown[],
): (typeof ActionChoice)[keyof typeof ActionChoice] {
  assertAllowedMoves(allowedMoves);
  if (allowedMoves.length === 1) {
    return ActionChoice.Passive;
  }
  return ActionChoice.Active;
}

/**
 * Who submits the move. Being passive never changes it, so it does not reveal
 * that a player had only one option.
 *
 * @example
 * moveSubmitter(true); // "Engine"
 */
export function moveSubmitter(
  actorIsEliminated: boolean,
): (typeof MoveSubmitter)[keyof typeof MoveSubmitter] {
  if (actorIsEliminated) {
    return MoveSubmitter.Engine;
  }
  return MoveSubmitter.Actor;
}

/**
 * The move for whoever does not choose: a bot, an eliminated player, or one
 * whose time ran out. It draws once even with a single allowed move, so its
 * speed, and the next random state, do not reveal whether there was a choice.
 *
 * @example
 * automaticMove(["a", "b"], AlwaysLowest).chosen; // "a"
 *
 * @param allowedMoves At least one.
 * @throws {Error} With no allowed move.
 */
export function automaticMove<Move>(
  allowedMoves: readonly Move[],
  randomState: RandomState,
): RandomChoice<Move> {
  assertAllowedMoves(allowedMoves);
  return pickOneOf(allowedMoves, randomState);
}

function assertOrigin<Origin extends ActionKind["origin"]>(
  kind: ActionKind,
  origin: Origin,
): asserts kind is Extract<ActionKind, { readonly origin: Origin }> {
  if (kind.origin !== origin) {
    throw new Error(
      `the action kind origin must be ${origin}: expected ${origin}, got ${kind.origin}`,
    );
  }
}

function assertAllowedMoves(allowedMoves: readonly unknown[]): void {
  if (allowedMoves.length < 1) {
    throw new Error(
      `the allowed moves must be at least 1: expected 1 or more, got ${JSON.stringify(allowedMoves)}`,
    );
  }
}

/**
 * Checks that a kind, maybe written by a client, gives everything the other
 * modules ask of a main action, and of the chained action it requires. It
 * cannot check that a function does what it should, nor that it is pure: a
 * random move must use only the random state that it receives.
 *
 * @example
 * validateMainAction(GuessAction).status; // "Valid"
 */
export function validateMainAction(kind: UncheckedKind): Check {
  if (kind.origin !== ActionOrigin.Main) {
    return invalid("only a main action can be picked");
  }
  if (lacksAnyOf(kind, mainKindProperties)) {
    return invalid("the main action is incomplete");
  }
  if (isNothing(kind.requires)) {
    return VALID;
  }
  return validateChainedAction(kind.requires);
}

/** @param kind The one a main action requires. */
function validateChainedAction(kind: UncheckedKind): Check {
  if (kind.origin !== ActionOrigin.Chained) {
    return invalid("only a chained action can be required");
  }
  if (lacksAnyOf(kind, chainedKindProperties)) {
    return invalid("the chained action is incomplete");
  }
  if (!isNothing(kind.requires)) {
    return invalid("a chained action cannot require another one yet");
  }
  return VALID;
}

/** "requires: none": a client may write null or leave the property out. */
function isNothing(required: unknown): required is null | undefined {
  return required === null || required === undefined;
}

/**
 * `false` is an answer, so only a property that is not there is missing. A
 * name that is empty, or not a text, is not a name.
 */
function lacksAnyOf(
  kind: UncheckedKind,
  properties: readonly string[],
): boolean {
  if (typeof kind.name !== "string" || kind.name === "") {
    return true;
  }
  return properties.some((property) => kind[property] === undefined);
}
