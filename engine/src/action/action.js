// Spec: prototype/deliverable4/interaction5/action/action
// What every action has in common: who must act, who submits the move, whether
// there is a choice and what is required next. It never looks inside a move, so
// a new kind of action needs no change here. Each kind gives its own functions,
// and main-turn, sub-turn and match only use those (D82).
import { pickOneOf } from "../randomness/randomness.ts";
import { VALID, invalid } from "../shared/verdict.ts";

/** @typedef {import("../randomness/randomness.ts").RandomState} RandomState */
/** @typedef {import("../item/item-collection.ts").Partition} Partition */
/** @typedef {import("../shared/player-status.ts").Status} Status */
/** @typedef {import("../shared/verdict.ts").Check} Check */
/**
 * A kind is a fixed value of the module that defines it, like a name. Its
 * functions are not data of a match. A main kind gives `canEndMatch` and the
 * first five functions, and a chained kind the last three.
 *
 * @typedef {object} ActionKind
 * @property {"Main" | "Chained"} origin Picked by a player, or only required.
 * @property {ActionKind | null} requires The chained kind it requires next.
 * @property {boolean} [canEndMatch] True when statusAfter can give Winner or
 *   Eliminated: the last player left wins.
 * @property {(partition: Partition, move: unknown) => unknown} [acceptMainMove]
 *   The move, or the error of its module when it is not allowed.
 * @property {(partition: Partition, action: Action, move: unknown, required: Action[], moves: PlayerMove[]) => unknown} [outcomeOf]
 *   What the action leads to. Both lists are empty when it requires nothing.
 * @property {(outcome: unknown) => Status} [statusAfter]
 *   The status of the actor after it: Active when nothing changes.
 * @property {(outcome: unknown, viewerPosition: number) => unknown} [outcomeSeenBy]
 *   The outcome, with Hidden instead of what this player may not know.
 * @property {(partition: Partition, randomState: RandomState) => import("../randomness/randomness.ts").RandomChoice<unknown>} [randomMainMove]
 *   An allowed move, picked at random, for a bot, with the next random state.
 * @property {(partition: Partition, position: number, mainMove: unknown) => unknown[]} [allowedMoves]
 *   The moves this player can submit.
 * @property {(partition: Partition, position: number, mainMove: unknown, move: unknown) => unknown} [acceptChainedMove]
 *   The move, or the error of its module when it is not allowed.
 * @property {(move: unknown) => boolean} [endsSubTurn]
 *   True when nobody after this player has to act.
 *
 * Every function of a kind is a rule, also in a kind that a client adds: it
 * returns its result and changes nothing it receives. Only randomMainMove
 * makes a random choice. It uses the random state that it receives, returns
 * the move with the next one, and has no random numbers of its own (D88). The
 * Engine cannot look inside a function to check this; a scale run helps to find a
 * mistake (see R12 of scale-run).
 */
/**
 * A move, and the player it was submitted for.
 *
 * @typedef {object} PlayerMove
 * @property {number} position
 * @property {unknown} move
 */
/**
 * @typedef {object} Action
 * @property {ActionKind} kind
 * @property {number} actorPosition
 */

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
  /**
   * @example
   * new InvalidMove("this move is not allowed").reason; // "this move is not allowed"
   *
   * @param {string} reason
   * @param {string} [message] Says more, such as the move received.
   */
  constructor(reason, message = reason) {
    super(message);
    this.name = "InvalidMove";
    this.reason = reason;
  }
}

export const ActionOrigin = Object.freeze({
  Main: "Main",
  Chained: "Chained",
});

export const ActionChoice = Object.freeze({
  Active: "ActiveAction",
  Passive: "PassiveAction",
});

export const MoveSubmitter = Object.freeze({
  Actor: "Actor",
  Engine: "Engine",
});

/**
 * The action a player picks on their turn.
 *
 * @example
 * startMainAction(FinalAnswerAction, 1, false); // { kind, actorPosition: 1 }
 *
 * @param {ActionKind} kind A main one.
 * @param {number} actorPosition
 * @param {boolean} actorIsEliminated
 * @returns {Action}
 * @throws {Error} For a chained kind or an eliminated actor.
 */
export function startMainAction(kind, actorPosition, actorIsEliminated) {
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
 * @param {Action} action
 * @param {number[]} positions Every player, in sub turn order.
 * @returns {Action[]} In the order of `positions`.
 * @throws {Error} When the required kind is not chained.
 */
export function requiredActions(action, positions) {
  if (requiresNothing(action.kind)) {
    return [];
  }
  const kind = action.kind.requires;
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
 * @param {unknown[]} allowedMoves At least one.
 * @returns {"ActiveAction" | "PassiveAction"}
 * @throws {Error} With no allowed move.
 */
export function activeOrPassive(allowedMoves) {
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
 *
 * @param {boolean} actorIsEliminated
 * @returns {"Actor" | "Engine"}
 */
export function moveSubmitter(actorIsEliminated) {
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
 * @template Move
 * @param {Move[]} allowedMoves At least one.
 * @param {RandomState} randomState
 * @returns {import("../randomness/randomness.ts").RandomChoice<Move>}
 * @throws {Error} With no allowed move.
 */
export function automaticMove(allowedMoves, randomState) {
  assertAllowedMoves(allowedMoves);
  return pickOneOf(allowedMoves, randomState);
}

/**
 * @param {ActionKind} kind
 * @param {"Main" | "Chained"} origin
 */
function assertOrigin(kind, origin) {
  if (kind.origin !== origin) {
    throw new Error(
      `the action kind origin must be ${origin}: expected ${origin}, got ${kind.origin}`,
    );
  }
}

/** @param {unknown[]} allowedMoves */
function assertAllowedMoves(allowedMoves) {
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
 *
 * @param {ActionKind} kind
 * @returns {Check}
 */
export function validateMainAction(kind) {
  if (kind.origin !== ActionOrigin.Main) {
    return invalid("only a main action can be picked");
  }
  if (lacksAnyOf(kind, mainKindProperties)) {
    return invalid("the main action is incomplete");
  }
  if (requiresNothing(kind)) {
    return VALID;
  }
  return validateChainedAction(kind.requires);
}

/**
 * @param {ActionKind} kind The one a main action requires.
 * @returns {Check}
 */
function validateChainedAction(kind) {
  if (kind.origin !== ActionOrigin.Chained) {
    return invalid("only a chained action can be required");
  }
  if (lacksAnyOf(kind, chainedKindProperties)) {
    return invalid("the chained action is incomplete");
  }
  if (!requiresNothing(kind)) {
    return invalid("a chained action cannot require another one yet");
  }
  return VALID;
}

/**
 * "requires: none": a client may write null or leave the property out.
 *
 * @param {ActionKind} kind
 * @returns {boolean}
 */
function requiresNothing(kind) {
  return kind.requires === null || kind.requires === undefined;
}

/**
 * `false` is an answer, so only a property that is not there is missing.
 *
 * @param {ActionKind} kind
 * @param {string[]} names
 * @returns {boolean}
 */
function lacksAnyOf(kind, names) {
  return names.some((name) => kind[name] === undefined);
}
