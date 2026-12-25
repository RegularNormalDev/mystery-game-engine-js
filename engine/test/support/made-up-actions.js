// Made-up action kinds, so the cases of match, sub-turn and main-turn do not
// depend on a real action (prototype/deliverable4/interaction2).
import { ActionOrigin } from "../../src/action/action.js";
import { PlayerStatus } from "../../src/shared/player-status.js";

/** What a made-up kind raises for a move it does not allow. */
export class InvalidMove extends Error {
  /** @param {unknown} move */
  constructor(move) {
    super(`this move is not allowed: got ${JSON.stringify(move)}`);
    this.name = "InvalidMove";
    this.reason = "this move is not allowed";
  }
}

/**
 * @param {unknown[]} allowed
 * @param {unknown} move
 */
function acceptOneOf(allowed, move) {
  if (!allowed.includes(move)) {
    throw new InvalidMove(move);
  }
  return move;
}

const seenByEveryone = (outcome) => outcome;

/** Chained: `a`, `b` and `end`, which ends the sub turn. Position 4 can only submit `a`. */
export const Reply = Object.freeze({
  origin: ActionOrigin.Chained,
  requires: null,
  allowedMoves: (partition, position) =>
    position === 4 ? ["a"] : ["a", "b", "end"],
  acceptChainedMove: (partition, position, mainMove, move) =>
    acceptOneOf(Reply.allowedMoves(partition, position, mainMove), move),
  endsSubTurn: (move) => move === "end",
});

const statusOfDeclare = {
  win: PlayerStatus.Winner,
  lose: PlayerStatus.Eliminated,
  stay: PlayerStatus.Active,
};

/** Main, requires nothing: `win`, `lose` or `stay`, and the outcome is the same word. */
export const Declare = Object.freeze({
  origin: ActionOrigin.Main,
  requires: null,
  acceptMainMove: (partition, move) =>
    acceptOneOf(["win", "lose", "stay"], move),
  outcomeOf: (partition, action, move) => move,
  statusAfter: (outcome) => statusOfDeclare[outcome],
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`, and the outcome is the moves of the others, in order. */
export const Ask = Object.freeze({
  origin: ActionOrigin.Main,
  requires: Reply,
  acceptMainMove: (partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (partition, action, move, required, moves) =>
    moves.map((done) => done.move),
  statusAfter: () => PlayerStatus.Active,
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`; `win` if someone submitted `end`, and `lose` if not. */
export const Dare = Object.freeze({
  origin: ActionOrigin.Main,
  requires: Reply,
  acceptMainMove: (partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (partition, action, move, required, moves) =>
    moves.some((done) => done.move === "end") ? "win" : "lose",
  statusAfter: (outcome) =>
    outcome === "win" ? PlayerStatus.Winner : PlayerStatus.Eliminated,
  outcomeSeenBy: seenByEveryone,
});
