// Spec: prototype/deliverable4/interaction2/action
// What every action has in common: who must act, who submits the move, whether
// there is a choice and what is required next. It never looks inside a move, so
// a new kind of action needs no change here. Each kind gives its own functions,
// and main-turn, sub-turn and match only use those (D82).

/** @typedef {import("../shared/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../shared/item-collection.js").Partition} Partition */
/** @typedef {import("../shared/player-status.js").Status} Status */
/**
 * A kind is a fixed value of the module that defines it, like a name. Its
 * functions are not data of a match. A main kind gives the first four, and a
 * chained kind the last three.
 *
 * @typedef {object} ActionKind
 * @property {"Main" | "Chained"} origin Picked by a player, or only required.
 * @property {ActionKind | null} requires The chained kind it requires next.
 * @property {(partition: Partition, move: unknown) => unknown} [acceptMainMove]
 *   The move, or the error of its module when it is not allowed.
 * @property {(partition: Partition, action: Action, move: unknown, required: Action[], moves: PlayerMove[]) => unknown} [outcomeOf]
 *   What the action leads to. Both lists are empty when it requires nothing.
 * @property {(outcome: unknown) => Status} [statusAfter]
 *   The status of the actor after it: Active when nothing changes.
 * @property {(outcome: unknown, viewerPosition: number) => unknown} [outcomeSeenBy]
 *   The outcome, with Hidden instead of what this player may not know.
 * @property {(partition: Partition, position: number, mainMove: unknown) => unknown[]} [allowedMoves]
 *   The moves this player can submit.
 * @property {(partition: Partition, position: number, mainMove: unknown, move: unknown) => unknown} [acceptChainedMove]
 *   The move, or the error of its module when it is not allowed.
 * @property {(move: unknown) => boolean} [endsSubTurn]
 *   True when nobody after this player has to act.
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
  const kind = action.kind.requires;
  if (kind === null) {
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
 * The move the Engine submits. It draws once even with a single allowed move,
 * so its speed does not reveal whether there was a choice.
 *
 * @example
 * automaticMove(["a", "b"], (low) => low); // "a"
 *
 * @template Move
 * @param {Move[]} allowedMoves At least one.
 * @param {RandomInteger} randomInteger
 * @returns {Move}
 * @throws {Error} With no allowed move.
 */
export function automaticMove(allowedMoves, randomInteger) {
  assertAllowedMoves(allowedMoves);
  return allowedMoves[randomInteger(0, allowedMoves.length - 1)];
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
