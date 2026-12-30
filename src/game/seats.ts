// Spec: prototype/deliverable5/interaction4/game/game-session
// The seats of game-session: who plays each position now (D141). These are its
// pure functions about them, in their own file because of its size. The rules
// of the match do not know the seats.
import { setSizesOf } from "./game-settings.ts";
import { drawPositions } from "../match/match.ts";
import { entryAt } from "../shared/entry-at.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { GameSettings, PlayerId } from "./game-settings.ts";

/** Only the client changes it: the Engine knows nothing about connections (D142). */
export const SeatState = Object.freeze({
  /** Its player plays it. */
  Present: "Present",
  /** Its player does not play now, for any reason. */
  Away: "Away",
  /** A bot plays it, and its player can take it back. */
  Bot: "Bot",
} as const);
export type SeatStateName = (typeof SeatState)[keyof typeof SeatState];

/** One for each position. */
export type Seat = {
  /**
   * Null for a bot of the settings. It never changes, also while a bot plays
   * for this player.
   */
  readonly playerId: PlayerId | null;
  readonly position: number;
  readonly state: SeatStateName;
};

/** What everyone sees of a seat: never an ID (D150). */
export type SeatView = {
  readonly position: number;
  readonly state: SeatStateName;
};

/**
 * The chosen positions, or random ones for everybody: the positions left
 * over are for the bots. Chosen positions use up no random number.
 *
 * @example
 * drawSeats(completeGame(["a", "b"]), AlwaysLowest).chosen[0]; // { playerId: "a", position: 1, state: "Present" }
 *
 * @returns The seats of the players first, in the order of their IDs.
 */
export function drawSeats(
  settings: GameSettings,
  randomState: RandomState,
): RandomChoice<readonly Seat[]> {
  const { playerCount } = setSizesOf(settings);
  const chosen = settings.chosenPositions;
  const positions = chosen
    ? { chosen, randomState }
    : drawPositions(playerCount, randomState);
  const seats = settings.playerIds.map((playerId, index) => ({
    playerId,
    position: entryAt(positions.chosen, index),
    state: SeatState.Present,
  }));
  return {
    chosen: [...seats, ...botSeats(playerCount, seats)],
    randomState: positions.randomState,
  };
}

/** A seat for each position that no player has. */
function botSeats(
  playerCount: number,
  taken: readonly Seat[],
): readonly Seat[] {
  return Array.from({ length: playerCount }, (_, index) => index + 1)
    .filter((position) => seatAt(taken, position) === undefined)
    .map((position) => ({ playerId: null, position, state: SeatState.Bot }));
}

/**
 * @example
 * seatAt(session.seats, 2)?.state; // "Bot"
 */
export function seatAt(
  seats: readonly Seat[],
  position: number,
): Seat | undefined {
  return seats.find((seat) => seat.position === position);
}

/**
 * A bot of the settings has no ID, so nobody can ask for its seat, not even a
 * client that sends no ID.
 *
 * @example
 * seatOfPlayer(session.seats, "a")?.position; // 1
 *
 * @returns Undefined when this player is not in the game.
 */
export function seatOfPlayer(
  seats: readonly Seat[],
  playerId: PlayerId,
): Seat | undefined {
  return seats
    .filter((seat) => seat.playerId !== null)
    .find((seat) => seat.playerId === playerId);
}

/**
 * The seats, with this state for one of them.
 *
 * @example
 * seatsWithState(session.seats, 2, "Away");
 *
 * @param seats Not changed.
 */
export function seatsWithState(
  seats: readonly Seat[],
  position: number,
  state: SeatStateName,
): readonly Seat[] {
  return seats.map((seat) =>
    seat.position === position ? { ...seat, state } : seat,
  );
}

const reasons: Readonly<Record<SeatStateName, string>> = {
  Present: "this player is present",
  Away: "this player is away",
  Bot: "a bot plays for this player",
};

/**
 * Why a call does not fit a seat in this state (D148).
 *
 * @example
 * seatStateReason("Away"); // "this player is away"
 */
export function seatStateReason(state: SeatStateName): string {
  return reasons[state];
}

/**
 * In the order of the positions, so the order says nothing about the IDs.
 *
 * @example
 * visibleSeatStates(session.seats)[0]; // { position: 1, state: "Present" }
 */
export function visibleSeatStates(seats: readonly Seat[]): readonly SeatView[] {
  return seats
    .map(({ position, state }) => ({ position, state }))
    .toSorted((one, other) => one.position - other.position);
}
