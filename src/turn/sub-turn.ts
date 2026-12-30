// Spec: prototype/deliverable5/interaction4/turn/sub-turn
// The other players do a chained action, one at a time, until a move ends it
// or everyone has acted. It is the same for every chained action: the kind
// says which moves are allowed and which end it (D80). It receives its order
// (D81), and knows no action by name.
import {
  MoveSubmitter,
  automaticMove,
  moveSubmitter,
} from "../action/action.ts";
import { entryAt } from "../shared/entry-at.ts";
import type {
  ChainedAction,
  MainAction,
  PlayerMove,
} from "../action/action.ts";
import type { Partition } from "../item/item-collection.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";

export type SubTurn = {
  /** The action that requires the others. */
  readonly mainAction: MainAction;
  /** Its move, such as the items of a guess. */
  readonly mainMove: unknown;
  /** A chained action for each player who may have to act, in order. */
  readonly required: readonly ChainedAction[];
  /** One for each player who has acted, in order. */
  readonly moves: readonly PlayerMove[];
};

/**
 * Starts the sub turn of a main action.
 *
 * @example
 * startSubTurn(guessAction, [5, 7], requiredActions(guessAction, [2, 3, 1]));
 *
 * @param mainMove Copied.
 * @param required From requiredActions; at least one.
 * @throws {Error} When nobody has to act.
 */
export function startSubTurn(
  mainAction: MainAction,
  mainMove: unknown,
  required: readonly ChainedAction[],
): SubTurn {
  if (required.length === 0) {
    throw new Error(
      "a sub turn needs somebody to act: expected at least one required action, got none",
    );
  }
  const copied = structuredClone(mainMove);
  return { mainAction, mainMove: copied, required, moves: [] };
}

/**
 * Over at a move that ends it, or after the last player.
 *
 * @example
 * isSubTurnOver(startSubTurn(guessAction, [5, 7], required)); // false
 */
export function isSubTurnOver(subTurn: SubTurn): boolean {
  const last = subTurn.moves.at(-1);
  if (last === undefined) {
    return false;
  }
  const { kind } = entryAt(subTurn.required, 0);
  return (
    kind.endsSubTurn(last.move) ||
    subTurn.moves.length === subTurn.required.length
  );
}

/**
 * The chained action that has to be done now.
 *
 * @example
 * currentAction(subTurn).actorPosition; // 2
 *
 * @param subTurn Not over.
 * @throws {Error} When the sub turn is over.
 */
export function currentAction(subTurn: SubTurn): ChainedAction {
  assertNotOver(subTurn);
  return entryAt(subTurn.required, subTurn.moves.length);
}

/**
 * The position of the player who must act now.
 *
 * @example
 * currentActor(subTurn); // 2 when position 1 has just guessed
 *
 * @param subTurn Not over.
 * @throws {Error} When the sub turn is over.
 */
export function currentActor(subTurn: SubTurn): number {
  return currentAction(subTurn).actorPosition;
}

/**
 * The move of the current actor. It gives a new sub turn, and the one passed
 * in stays as it was.
 *
 * @example
 * subTurn = playChainedAction(subTurn, partition, { type: "Skip" });
 *
 * @param subTurn Not changed.
 * @returns A new sub turn.
 * @throws {Error} When the sub turn is over.
 * @throws {Error} The error of the chained action for a move it does not
 *   allow, such as InvalidResponse. Then there is no new sub turn.
 */
export function playChainedAction(
  subTurn: SubTurn,
  partition: Partition,
  move: unknown,
): SubTurn {
  const { kind, actorPosition } = currentAction(subTurn);
  const { mainMove } = subTurn;
  const accepted = kind.acceptChainedMove(
    partition,
    actorPosition,
    mainMove,
    move,
  );
  const done = { position: actorPosition, move: accepted };
  return { ...subTurn, moves: [...subTurn.moves, done] };
}

/**
 * What the current actor can submit. `match` shows it only to that player
 * (D105).
 *
 * @example
 * allowedChainedMoves(subTurn, partition); // ["Skip"] when 2 holds nothing guessed
 *
 * @param subTurn Not over.
 * @throws {Error} When the sub turn is over: nobody has to act.
 */
export function allowedChainedMoves(
  subTurn: SubTurn,
  partition: Partition,
): readonly unknown[] {
  const { kind, actorPosition } = currentAction(subTurn);
  return kind.allowedMoves(partition, actorPosition, subTurn.mainMove);
}

/**
 * One allowed move of the current actor, for a player who does not choose:
 * a bot, or a player who is eliminated, away or out of time. The sub turn does
 * not change.
 *
 * @example
 * randomChainedMove(subTurn, partition, AlwaysLowest).chosen;
 *
 * @returns The move, and the next random state.
 * @throws {Error} When the sub turn is over.
 */
export function randomChainedMove(
  subTurn: SubTurn,
  partition: Partition,
  randomState: RandomState,
): RandomChoice<unknown> {
  return automaticMove(allowedChainedMoves(subTurn, partition), randomState);
}

/**
 * The engine acts at once for eliminated players, until a player who is still
 * in the match must act, or the sub turn is over. Each move uses the random
 * state that the one before returned. The sub turn does not keep it: the
 * match does.
 *
 * @example
 * playForEliminated(subTurn, partition, [2], match.randomState).chosen;
 *
 * @param subTurn Not changed.
 * @param eliminated The positions of those players.
 * @returns The same sub turn and random state when
 *   the engine chose nothing, or new ones.
 */
export function playForEliminated(
  subTurn: SubTurn,
  partition: Partition,
  eliminated: readonly number[],
  randomState: RandomState,
): RandomChoice<SubTurn> {
  let current: RandomChoice<SubTurn> = { chosen: subTurn, randomState };
  while (!isSubTurnOver(current.chosen)) {
    const isEliminated = eliminated.includes(currentActor(current.chosen));
    if (moveSubmitter(isEliminated) === MoveSubmitter.Actor) {
      return current;
    }
    current = playRandomChainedMove(current, partition);
  }
  return current;
}

/** The engine picks the move of the current actor, and plays it. */
function playRandomChainedMove(
  current: RandomChoice<SubTurn>,
  partition: Partition,
): RandomChoice<SubTurn> {
  const move = randomChainedMove(
    current.chosen,
    partition,
    current.randomState,
  );
  const nextSubTurn = playChainedAction(current.chosen, partition, move.chosen);
  return { chosen: nextSubTurn, randomState: move.randomState };
}

function assertNotOver(subTurn: SubTurn): void {
  if (!isSubTurnOver(subTurn)) {
    return;
  }
  const received = JSON.stringify(subTurn.moves);
  throw new Error(
    `the sub turn is already over: expected a sub turn with a player to act, got ${received}`,
  );
}
