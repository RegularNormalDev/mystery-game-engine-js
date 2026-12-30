// Spec: prototype/deliverable5/interaction4/replay/replay-log
// What is needed to play a game again from the start (D154): its seed, its
// settings and its events, as plain data. It is pure: game-session writes the
// log of its game with it, and replay plays a log again (D164). A log has the
// seed, so until the game is over it is only for the client (D161).
import { validateRegistry } from "../game/game-settings.ts";
import {
  settingsWithNames,
  settingsWithNulls,
  validateNames,
} from "../game/snapshot.ts";
import { seedOf } from "../randomness/randomness.ts";
import { copyOf } from "../shared/copy.ts";
import { isSameData } from "../shared/same-data.ts";
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import type {
  GameSettings,
  PlayerId,
  Registry,
} from "../game/game-settings.ts";
import type { NamedSettings, Snapshot } from "../game/snapshot.ts";
import type { MatchState } from "../match/match.ts";
import type { Check } from "../shared/verdict.ts";

/**
 * It goes up when the form of a log changes, and also when the generator or any
 * rule of the game changes: an old log would show another game, and nobody
 * would notice (D159).
 */
const LogVersion = 1;

/** What a replay cannot work out on its own (D155). */
export const EventType = Object.freeze({
  /** A move of a player was accepted. */
  MoveSent: "MoveSent",
  Paused: "Paused",
  Resumed: "Resumed",
  MarkedAway: "MarkedAway",
  MarkedPresent: "MarkedPresent",
  ReplacedWithBot: "ReplacedWithBot",
  SeatReclaimed: "SeatReclaimed",
  /** A time limit had ended when a call noticed it. */
  TimeExpired: "TimeExpired",
  /** An unfinished game came back from a snapshot. */
  Restored: "Restored",
} as const);

/** The events of the four seat calls. */
export type SeatEventType =
  | typeof EventType.MarkedAway
  | typeof EventType.MarkedPresent
  | typeof EventType.ReplacedWithBot
  | typeof EventType.SeatReclaimed;

type MoveSentEvent = {
  readonly type: typeof EventType.MoveSent;
  readonly now: number;
  /** A player number, not a position (D160). */
  readonly player: number;
  /** The name of the main action, or null for a move in a sub turn. */
  readonly action: string | null;
  /** As the player sent it, because a replay sends it again. */
  readonly move: unknown;
};

/** Every field that an event does not have is left out. */
export type ReplayEvent =
  | MoveSentEvent
  | {
      readonly type:
        | typeof EventType.Paused
        | typeof EventType.Resumed
        | typeof EventType.TimeExpired;
      /** The current time of the call. */
      readonly now: number;
    }
  | {
      readonly type: SeatEventType;
      readonly now: number;
      readonly player: number;
    }
  | {
      /** It has no current time: a game comes back paused (D158). */
      readonly type: typeof EventType.Restored;
      /** Null when the game has no time limit. */
      readonly remainingTime: number | null;
    };

export type ReplayLog = {
  readonly version: number;
  readonly seed: string;
  /** With names, and with player numbers instead of IDs. */
  readonly settings: NamedSettings;
  /** The current time when the game started. */
  readonly startedAt: number;
  /** In order. */
  readonly events: readonly ReplayEvent[];
};

/**
 * The log of a game that starts now.
 *
 * @example
 * newLog(completeGame(["a", "b"]), seed, 100).settings.playerIds; // [1, 2]
 *
 * @returns It shares nothing with the settings.
 */
export function newLog(
  settings: GameSettings,
  seed: string,
  now: number,
): ReplayLog {
  return copyOf({
    version: LogVersion,
    seed,
    settings: settingsWithNumbers(settingsWithNames(settings)),
    startedAt: now,
    events: [],
  });
}

/** The players may get the log, and nobody sees the ID of another one (D160). */
function settingsWithNumbers(settings: NamedSettings): NamedSettings {
  return {
    ...settings,
    playerIds: settings.playerIds.map((_, index) => index + 1),
  };
}

/**
 * 1 for the first ID that the client gave. It is not the position.
 *
 * @example
 * playerNumberOf(completeGame(["a", "b"]), "b"); // 2
 *
 * @param playerId One of the settings.
 */
export function playerNumberOf(
  settings: GameSettings,
  playerId: PlayerId,
): number {
  return settings.playerIds.indexOf(playerId) + 1;
}

/**
 * The event of an accepted move.
 *
 * @example
 * moveEvent(1, match, { kind: GuessAction, move: [7, 9] }, 105).action; // "GuessAction"
 *
 * @param player The player number.
 * @param match The one before the move.
 * @param move Copied. A ChosenAction for a main move.
 */
export function moveEvent(
  player: number,
  match: MatchState,
  move: unknown,
  now: number,
): MoveSentEvent {
  const sent =
    match.subTurn === null
      ? mainMoveOf(match, move)
      : { action: null, move: copyOf(move) };
  return { type: EventType.MoveSent, now, player, ...sent };
}

/** The match accepted it, so it is a ChosenAction with one of its actions. */
function mainMoveOf(
  match: MatchState,
  chosen: unknown,
): Pick<MoveSentEvent, "action" | "move"> {
  if (typeof chosen === "object" && chosen !== null && "kind" in chosen) {
    const kind = match.mainActions.find((each) => each === chosen.kind);
    if (kind !== undefined && "move" in chosen) {
      return { action: kind.name, move: copyOf(chosen.move) };
    }
  }
  throw new Error(
    `an accepted main move must be a chosen action: expected { kind, move }, got ${JSON.stringify(chosen)}`,
  );
}

/**
 * @example
 * logWithEvent(log, { type: "Paused", now: 125 });
 *
 * @param log Not changed. Null when the game has no log: it does not start one
 *   in the middle, because it could not be replayed (D163).
 */
export function logWithEvent(
  log: ReplayLog | null,
  event: ReplayEvent,
): ReplayLog | null {
  return log && { ...log, events: [...log.events, event] };
}

/**
 * The log as it was after that many events.
 *
 * @example
 * logUpTo(log, 0).events; // []
 *
 * @param log Not changed.
 */
export function logUpTo(
  log: ReplayLog | null,
  eventCount: number,
): ReplayLog | null {
  return log && { ...log, events: log.events.slice(0, eventCount) };
}

/**
 * The log with null in every field that is left out. The prototype leaves out
 * what an event does not have, and so can another program.
 *
 * @example
 * logWithNulls(log).settings.globalSize; // null when the log has none
 *
 * @param log Not changed. One of another version comes back as it is, because
 *   its fields are not known.
 */
export function logWithNulls(log: ReplayLog): ReplayLog {
  if (log.version !== LogVersion) {
    return log;
  }
  return {
    ...log,
    settings: settingsWithNulls(log.settings),
    events: log.events.map(eventWithNulls),
  };
}

/**
 * The same for one event. Only the fields that its type has are filled in.
 *
 * @example
 * eventWithNulls({ type: "MoveSent", now: 106, player: 2, move }).action; // null
 */
export function eventWithNulls(event: ReplayEvent): ReplayEvent {
  if (event.type === EventType.MoveSent) {
    return { ...event, action: event.action ?? null, move: event.move ?? null };
  }
  if (event.type === EventType.Restored) {
    return { ...event, remainingTime: event.remainingTime ?? null };
  }
  return event;
}

/**
 * Says whether a log can be played with this registry. It does not check the
 * settings, the seed or the events: replay does, by playing them.
 *
 * @example
 * validateLog({ ...log, version: 0 }, registry).reason; // "this log has another version"
 */
export function validateLog(log: ReplayLog, registry: Registry): Check {
  if (log.version !== LogVersion) {
    return invalid("this log has another version");
  }
  const verdict = validateRegistry(registry);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const names = mainActionNamesInLog(log);
  return validateNames(log.settings.turnType, names, registry);
}

function mainActionNamesInLog({
  settings,
  events,
}: ReplayLog): readonly string[] {
  const inEvents = events.map((event) =>
    event.type === EventType.MoveSent ? event.action : null,
  );
  return [...settings.mainActions, ...inEvents.filter((name) => name !== null)];
}

/**
 * Says whether the game of this snapshot can go on with this log. The log can
 * be newer: then its last events are cut off (D157).
 *
 * @example
 * validateLogFor(snapshot, otherLog, registry).reason; // "this log is of another game"
 *
 * @param snapshot One that validateSnapshot accepts.
 */
export function validateLogFor(
  snapshot: Snapshot,
  log: ReplayLog,
  registry: Registry,
): Check {
  const verdict = validateLog(log, registry);
  if (isInvalid(verdict)) {
    return verdict;
  }
  if (snapshot.eventCount === null) {
    return invalid("this snapshot is of a game with no log");
  }
  if (!isOfSameGame(snapshot, log)) {
    return invalid("this log is of another game");
  }
  return log.events.length < snapshot.eventCount
    ? invalid("this log ends before the snapshot")
    : VALID;
}

function isOfSameGame(snapshot: Snapshot, log: ReplayLog): boolean {
  return (
    log.seed === seedOf(snapshot.match.randomState) &&
    isSameData(log.settings, settingsWithNumbers(snapshot.settings))
  );
}
